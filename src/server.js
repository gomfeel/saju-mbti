const crypto = require('crypto');
const express = require('express');
const { withTransaction } = require('./db');
const { calculateSaju } = require('./saju-calculator');
const { createOrUpdateIndividualAnalysis } = require('./services/individual-analysis');
const { createPairCompatibilitiesForParticipant } = require('./services/pair-compatibility');

const app = express();
app.use(express.json({ limit: '1mb' }));

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MBTI_PATTERN = /^[EI][SN][TF][JP]$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function hashPin(pin) {
  return crypto.createHash('sha256').update(pin).digest('hex');
}

function validatePin(rawPin) {
  const pin = String(rawPin || '').trim();
  if (!/^\d{4}$/.test(pin)) {
    throw httpError(400, 'pin must be exactly 4 digits.');
  }
  return pin;
}

function normalizeParticipantInput(rawInput) {
  const input = rawInput || {};

  const name = String(input.name || '').trim();
  const birthDate = String(input.birthDate ?? input.birth_date ?? '').trim();
  const calendarType = String(input.calendarType ?? input.calendar_type ?? 'solar').trim().toLowerCase();
  const rawBirthTime = input.birthTime ?? input.birth_time ?? null;
  const birthTime = rawBirthTime === '' ? null : rawBirthTime;
  const gender = String(input.gender || '').trim().toLowerCase();
  const mbti = String(input.mbti || '').trim().toUpperCase();

  if (!name || name.length > 30) {
    throw httpError(400, 'name is required and must be 1-30 characters.');
  }
  if (!DATE_PATTERN.test(birthDate)) {
    throw httpError(400, 'birthDate must be YYYY-MM-DD.');
  }
  if (calendarType !== 'solar' && calendarType !== 'lunar') {
    throw httpError(400, 'calendarType must be "solar" or "lunar".');
  }
  if (birthTime !== null && !TIME_PATTERN.test(String(birthTime))) {
    throw httpError(400, 'birthTime must be HH:mm or null.');
  }
  if (gender !== 'male' && gender !== 'female') {
    throw httpError(400, 'gender must be "male" or "female".');
  }
  if (!MBTI_PATTERN.test(mbti)) {
    throw httpError(400, 'mbti must match ^[EI][SN][TF][JP]$.');
  }

  return {
    name,
    birthDate,
    calendarType,
    birthTime: birthTime === null ? null : String(birthTime),
    gender,
    mbti
  };
}

function serializeParticipant(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    name: row.name,
    birthDate: row.birth_date,
    calendarType: row.calendar_type,
    birthTime: row.birth_time,
    gender: row.gender,
    mbti: row.mbti,
    zodiacAnimal: row.zodiac_animal,
    isHost: row.is_host,
    joinedAt: row.joined_at
  };
}

function serializeAnalysis(row) {
  return {
    id: row.id,
    participantId: row.participant_id,
    summaryTitle: row.summary_title,
    personalitySummary: row.personality_summary,
    strengths: row.strengths,
    weaknesses: row.weaknesses,
    romanceStyle: row.romance_style,
    socialStyle: row.social_style,
    conflictTriggers: row.conflict_triggers,
    teamRole: row.team_role,
    createdAt: row.created_at
  };
}

function serializePair(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    participantAId: row.participant_a_id,
    participantBId: row.participant_b_id,
    compatibilityScore: row.compatibility_score,
    relationshipLevel: row.relationship_level,
    createdAt: row.created_at
  };
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.post(
  '/api/rooms',
  asyncRoute(async (req, res) => {
    const pin = validatePin(req.body?.pin);
    const roomName = String(req.body?.roomName ?? req.body?.name ?? '우리 모임 궁합방')
      .trim()
      .slice(0, 50) || '우리 모임 궁합방';
    const hostInput = normalizeParticipantInput(req.body?.host ?? req.body?.participant ?? req.body);

    const result = await withTransaction(async (client) => {
      const roomResult = await client.query(
        `
          INSERT INTO rooms (name, pin_hash, participant_count)
          VALUES ($1, $2, 1)
          RETURNING id, name, host_participant_id, participant_count, created_at, updated_at
        `,
        [roomName, hashPin(pin)]
      );
      const room = roomResult.rows[0];

      const saju = calculateSaju({
        birthDate: hostInput.birthDate,
        calendarType: hostInput.calendarType,
        birthTime: hostInput.birthTime,
        gender: hostInput.gender
      });

      const participantResult = await client.query(
        `
          INSERT INTO participants (
            room_id, name, birth_date, calendar_type, birth_time, gender, mbti, zodiac_animal, is_host
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
          RETURNING id, room_id, name, birth_date, calendar_type, birth_time, gender, mbti, zodiac_animal, is_host, joined_at
        `,
        [
          room.id,
          hostInput.name,
          hostInput.birthDate,
          hostInput.calendarType,
          hostInput.birthTime,
          hostInput.gender,
          hostInput.mbti,
          saju.zodiacAnimal
        ]
      );
      const hostParticipant = participantResult.rows[0];

      await client.query('UPDATE rooms SET host_participant_id = $1 WHERE id = $2', [
        hostParticipant.id,
        room.id
      ]);

      const { analysis } = await createOrUpdateIndividualAnalysis(client, hostParticipant, { saju });

      return { room, hostParticipant, analysis, saju };
    });

    res.status(201).json({
      room: {
        id: result.room.id,
        name: result.room.name,
        hostParticipantId: result.hostParticipant.id,
        participantCount: result.room.participant_count,
        createdAt: result.room.created_at,
        updatedAt: result.room.updated_at
      },
      hostParticipant: serializeParticipant(result.hostParticipant),
      hostAnalysis: serializeAnalysis(result.analysis),
      fourPillars: result.saju.fourPillars,
      dayStem: result.saju.dayStem,
      dayElement: result.saju.dayElement
    });
  })
);

app.post(
  '/api/rooms/:roomId/join',
  asyncRoute(async (req, res) => {
    const roomId = String(req.params.roomId || '').trim();
    if (!UUID_PATTERN.test(roomId)) {
      throw httpError(400, 'roomId must be a valid UUID.');
    }

    const pin = validatePin(req.body?.pin);
    const participantInput = normalizeParticipantInput(req.body?.participant ?? req.body);

    const result = await withTransaction(async (client) => {
      const roomResult = await client.query(
        `
          SELECT id, name, pin_hash, participant_count
          FROM rooms
          WHERE id = $1
          FOR UPDATE
        `,
        [roomId]
      );

      if (roomResult.rowCount === 0) {
        throw httpError(404, 'Room not found.');
      }

      const room = roomResult.rows[0];
      if (room.pin_hash !== hashPin(pin)) {
        throw httpError(401, 'Invalid room PIN.');
      }
      if (Number(room.participant_count) >= 10) {
        throw httpError(409, 'Room is full.');
      }

      const saju = calculateSaju({
        birthDate: participantInput.birthDate,
        calendarType: participantInput.calendarType,
        birthTime: participantInput.birthTime,
        gender: participantInput.gender
      });

      const participantResult = await client.query(
        `
          INSERT INTO participants (
            room_id, name, birth_date, calendar_type, birth_time, gender, mbti, zodiac_animal, is_host
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
          RETURNING id, room_id, name, birth_date, calendar_type, birth_time, gender, mbti, zodiac_animal, is_host, joined_at
        `,
        [
          room.id,
          participantInput.name,
          participantInput.birthDate,
          participantInput.calendarType,
          participantInput.birthTime,
          participantInput.gender,
          participantInput.mbti,
          saju.zodiacAnimal
        ]
      );

      const participant = participantResult.rows[0];
      const { analysis } = await createOrUpdateIndividualAnalysis(client, participant, { saju });
      const createdPairs = await createPairCompatibilitiesForParticipant(client, room.id, participant);

      const updateResult = await client.query(
        `
          UPDATE rooms
          SET participant_count = participant_count + 1
          WHERE id = $1
          RETURNING participant_count, updated_at
        `,
        [room.id]
      );

      return {
        roomId: room.id,
        participantCount: Number(updateResult.rows[0].participant_count),
        roomUpdatedAt: updateResult.rows[0].updated_at,
        participant,
        analysis,
        createdPairs,
        saju
      };
    });

    res.status(201).json({
      roomId: result.roomId,
      participantCount: result.participantCount,
      roomUpdatedAt: result.roomUpdatedAt,
      participant: serializeParticipant(result.participant),
      individualAnalysis: serializeAnalysis(result.analysis),
      pairCompatibilities: result.createdPairs.map(serializePair),
      fourPillars: result.saju.fourPillars,
      dayStem: result.saju.dayStem,
      dayElement: result.saju.dayElement
    });
  })
);

app.use((error, req, res, next) => {
  if (error.code === '23505' && error.constraint === 'uq_participants_room_name') {
    res.status(409).json({ error: 'A participant with the same name already exists in this room.' });
    return;
  }

  const status = error.status || 500;
  const message = status >= 500 ? 'Internal server error.' : error.message;
  res.status(status).json({ error: message });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = { app };
