const { calculateSaju } = require('../saju-calculator');

function normalizeBirthDate(value) {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value || '').slice(0, 10);
}

function normalizeBirthTime(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const raw = String(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

function asText(value, fallback) {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  return fallback;
}

function limit(value, maxLength) {
  return String(value || '').slice(0, maxLength);
}

async function pickTeamRole(client, mbtiCode, dayElement, fallbackRole) {
  const roleResult = await client.query(
    `
      SELECT role_name
      FROM team_role_rules
      WHERE ($1 LIKE COALESCE(mbti_pattern, $1))
        AND (
          element_pattern IS NULL
          OR $2 = ANY(string_to_array(replace(element_pattern, ' ', ''), ','))
        )
      ORDER BY priority ASC, id ASC
      LIMIT 1
    `,
    [mbtiCode, dayElement]
  );

  return roleResult.rows[0]?.role_name || fallbackRole;
}

async function createOrUpdateIndividualAnalysis(client, participant, options = {}) {
  const mbtiCode = String(participant.mbti || '').toUpperCase();
  const saju =
    options.saju ||
    calculateSaju({
      birthDate: normalizeBirthDate(participant.birth_date),
      calendarType: participant.calendar_type,
      birthTime: normalizeBirthTime(participant.birth_time),
      gender: participant.gender
    });

  const mbtiResult = await client.query(
    `
      SELECT code, title, summary, strengths, weaknesses, romance_style, social_style, conflict_style, team_role,
             energy_direction, decision_style
      FROM mbti_types
      WHERE code = $1
    `,
    [mbtiCode]
  );

  if (mbtiResult.rowCount === 0) {
    throw new Error(`Unsupported MBTI type: ${mbtiCode}`);
  }

  const mbti = mbtiResult.rows[0];

  const elementResult = await client.query(
    'SELECT name_ko FROM five_elements WHERE code = $1',
    [saju.dayElement]
  );
  const elementName = elementResult.rows[0]?.name_ko || saju.dayElement;

  const combinedResult = await client.query(
    `
      SELECT combined_title, personality_text, strengths_text, weaknesses_text
      FROM combined_personality_templates
      WHERE element = $1
        AND energy_direction = $2
        AND decision_style = $3
      LIMIT 1
    `,
    [saju.dayElement, mbti.energy_direction, mbti.decision_style]
  );
  const combined = combinedResult.rows[0];

  const romanceResult = await client.query(
    `
      SELECT romance_text, social_text
      FROM romance_templates
      WHERE element = $1
        AND mbti_code = $2
      LIMIT 1
    `,
    [saju.dayElement, mbtiCode]
  );
  const romanceTemplate = romanceResult.rows[0];

  const teamRole = await pickTeamRole(client, mbtiCode, saju.dayElement, mbti.team_role);

  const summaryTitle = limit(
    asText(combined?.combined_title, `${mbti.title} · ${elementName} 기운`),
    50
  );
  const personalitySummary = asText(
    combined?.personality_text,
    `${mbti.summary} 일간 오행(${saju.dayElement})의 기운이 강하게 작용합니다.`
  );
  const strengths = asText(
    combined?.strengths_text,
    `${mbti.strengths} 사주의 강점 요소와 결합되면 실행력이 높아집니다.`
  );
  const weaknesses = asText(
    combined?.weaknesses_text,
    `${mbti.weaknesses} 스트레스가 누적되면 사주 특성의 약점이 함께 드러날 수 있습니다.`
  );
  const romanceStyle = asText(romanceTemplate?.romance_text, mbti.romance_style);
  const socialStyle = asText(romanceTemplate?.social_text, mbti.social_style);
  const conflictTriggers = asText(mbti.conflict_style, '관계 내 갈등 시 직접적인 소통이 필요합니다.');

  const saveResult = await client.query(
    `
      INSERT INTO individual_analyses (
        participant_id, summary_title, personality_summary, strengths, weaknesses,
        romance_style, social_style, conflict_triggers, team_role
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (participant_id)
      DO UPDATE SET
        summary_title = EXCLUDED.summary_title,
        personality_summary = EXCLUDED.personality_summary,
        strengths = EXCLUDED.strengths,
        weaknesses = EXCLUDED.weaknesses,
        romance_style = EXCLUDED.romance_style,
        social_style = EXCLUDED.social_style,
        conflict_triggers = EXCLUDED.conflict_triggers,
        team_role = EXCLUDED.team_role
      RETURNING *
    `,
    [
      participant.id,
      summaryTitle,
      personalitySummary,
      strengths,
      weaknesses,
      romanceStyle,
      socialStyle,
      conflictTriggers,
      limit(teamRole, 100)
    ]
  );

  return { analysis: saveResult.rows[0], saju };
}

module.exports = {
  createOrUpdateIndividualAnalysis
};
