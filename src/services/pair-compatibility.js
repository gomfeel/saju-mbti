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

function clampScore(score) {
  if (score < 0) {
    return 0;
  }
  if (score > 100) {
    return 100;
  }
  return Math.round(score);
}

function scoreToLevel(score) {
  if (score >= 90) {
    return 5;
  }
  if (score >= 75) {
    return 4;
  }
  if (score >= 60) {
    return 3;
  }
  if (score >= 45) {
    return 2;
  }
  return 1;
}

function buildSajuInput(participant) {
  return {
    birthDate: normalizeBirthDate(participant.birth_date),
    calendarType: participant.calendar_type,
    birthTime: normalizeBirthTime(participant.birth_time),
    gender: participant.gender
  };
}

function getOrderedIds(a, b) {
  const idA = String(a.id);
  const idB = String(b.id);
  return idA < idB ? [idA, idB] : [idB, idA];
}

async function getOverallWeights(client) {
  const result = await client.query(
    `
      SELECT saju_weight, mbti_weight
      FROM combined_compatibility_rules
      WHERE category = 'overall'
      LIMIT 1
    `
  );

  if (result.rowCount === 0) {
    return { sajuWeight: 50, mbtiWeight: 50 };
  }

  return {
    sajuWeight: Number(result.rows[0].saju_weight),
    mbtiWeight: Number(result.rows[0].mbti_weight)
  };
}

async function getElementModifier(client, elementA, elementB) {
  const direct = await client.query(
    `
      SELECT score_modifier
      FROM element_relations
      WHERE element_a = $1 AND element_b = $2
      LIMIT 1
    `,
    [elementA, elementB]
  );

  if (direct.rowCount > 0) {
    return Number(direct.rows[0].score_modifier);
  }

  const reverse = await client.query(
    `
      SELECT score_modifier
      FROM element_relations
      WHERE element_a = $1 AND element_b = $2
      LIMIT 1
    `,
    [elementB, elementA]
  );

  return reverse.rowCount > 0 ? Number(reverse.rows[0].score_modifier) : 0;
}

async function getZodiacModifier(client, branchA, branchB) {
  const result = await client.query(
    `
      SELECT score_modifier
      FROM zodiac_compatibilities
      WHERE (branch_a = $1 AND branch_b = $2)
         OR (branch_a = $2 AND branch_b = $1)
      ORDER BY score_modifier DESC
      LIMIT 1
    `,
    [branchA, branchB]
  );

  return result.rowCount > 0 ? Number(result.rows[0].score_modifier) : 0;
}

async function getMbtiScore(client, mbtiA, mbtiB) {
  const sorted = [String(mbtiA || '').toUpperCase(), String(mbtiB || '').toUpperCase()].sort();
  const result = await client.query(
    `
      SELECT compatibility_score
      FROM mbti_compatibilities
      WHERE mbti_a = $1 AND mbti_b = $2
      LIMIT 1
    `,
    sorted
  );

  return result.rowCount > 0 ? Number(result.rows[0].compatibility_score) : 50;
}

async function upsertPairCompatibility(client, roomId, participantA, participantB, weights) {
  const sajuA = calculateSaju(buildSajuInput(participantA));
  const sajuB = calculateSaju(buildSajuInput(participantB));

  const elementModifier = await getElementModifier(client, sajuA.dayElement, sajuB.dayElement);
  const zodiacModifier = await getZodiacModifier(client, sajuA.zodiacBranch, sajuB.zodiacBranch);
  const sajuScore = clampScore(50 + elementModifier + zodiacModifier);
  const mbtiScore = await getMbtiScore(client, participantA.mbti, participantB.mbti);

  const weighted = (sajuScore * weights.sajuWeight + mbtiScore * weights.mbtiWeight) / 100;
  const compatibilityScore = clampScore(weighted);
  const relationshipLevel = scoreToLevel(compatibilityScore);

  const [participantAId, participantBId] = getOrderedIds(participantA, participantB);

  const saveResult = await client.query(
    `
      INSERT INTO pair_compatibilities (
        room_id, participant_a_id, participant_b_id, compatibility_score, relationship_level
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (room_id, participant_a_id, participant_b_id)
      DO UPDATE SET
        compatibility_score = EXCLUDED.compatibility_score,
        relationship_level = EXCLUDED.relationship_level
      RETURNING *
    `,
    [roomId, participantAId, participantBId, compatibilityScore, relationshipLevel]
  );

  return saveResult.rows[0];
}

async function createPairCompatibilitiesForParticipant(client, roomId, newParticipant) {
  const peersResult = await client.query(
    `
      SELECT id, room_id, name, birth_date, calendar_type, birth_time, gender, mbti, zodiac_animal, is_host
      FROM participants
      WHERE room_id = $1
        AND id <> $2
      ORDER BY joined_at ASC
    `,
    [roomId, newParticipant.id]
  );

  if (peersResult.rowCount === 0) {
    return [];
  }

  const weights = await getOverallWeights(client);
  const created = [];

  for (const peer of peersResult.rows) {
    const row = await upsertPairCompatibility(client, roomId, newParticipant, peer, weights);
    created.push(row);
  }

  return created;
}

module.exports = {
  createPairCompatibilitiesForParticipant
};
