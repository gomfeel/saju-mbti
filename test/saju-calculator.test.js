const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateSaju } = require('../src/saju-calculator');

test('calculates four pillars for solar datetime input', () => {
  const result = calculateSaju({
    birthDate: '1995-07-10',
    calendarType: 'solar',
    birthTime: '14:00',
    gender: 'male'
  });

  assert.deepEqual(result, {
    fourPillars: {
      year: { stem: '을', branch: '해', stemCode: 'eul', branchCode: 'hae' },
      month: { stem: '계', branch: '미', stemCode: 'gye', branchCode: 'mi' },
      day: { stem: '임', branch: '인', stemCode: 'im', branchCode: 'in' },
      hour: { stem: '정', branch: '미', stemCode: 'jeong', branchCode: 'mi' }
    },
    dayStem: 'im',
    dayElement: 'water',
    zodiacAnimal: '돼지',
    zodiacBranch: 'hae'
  });
});

test('returns hour pillar as null when birthTime is null', () => {
  const result = calculateSaju({
    birthDate: '1995-07-10',
    calendarType: 'solar',
    birthTime: null,
    gender: 'female'
  });

  assert.equal(result.fourPillars.hour, null);
});

test('converts lunar date to solar-equivalent calculation', () => {
  const solarResult = calculateSaju({
    birthDate: '1995-07-10',
    calendarType: 'solar',
    birthTime: '14:00',
    gender: 'male'
  });

  const lunarResult = calculateSaju({
    birthDate: '1995-06-13',
    calendarType: 'lunar',
    birthTime: '14:00',
    gender: 'male'
  });

  assert.deepEqual(lunarResult, solarResult);
});
