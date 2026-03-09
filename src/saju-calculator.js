const { Solar, Lunar } = require('lunar-javascript');

const STEM_MAP = {
  甲: { stem: '갑', stemCode: 'gap', element: 'wood' },
  乙: { stem: '을', stemCode: 'eul', element: 'wood' },
  丙: { stem: '병', stemCode: 'byeong', element: 'fire' },
  丁: { stem: '정', stemCode: 'jeong', element: 'fire' },
  戊: { stem: '무', stemCode: 'mu', element: 'earth' },
  己: { stem: '기', stemCode: 'gi', element: 'earth' },
  庚: { stem: '경', stemCode: 'gyeong', element: 'metal' },
  辛: { stem: '신', stemCode: 'sin', element: 'metal' },
  壬: { stem: '임', stemCode: 'im', element: 'water' },
  癸: { stem: '계', stemCode: 'gye', element: 'water' }
};

const BRANCH_MAP = {
  子: { branch: '자', branchCode: 'ja', animal: '쥐' },
  丑: { branch: '축', branchCode: 'chuk', animal: '소' },
  寅: { branch: '인', branchCode: 'in', animal: '호랑이' },
  卯: { branch: '묘', branchCode: 'myo', animal: '토끼' },
  辰: { branch: '진', branchCode: 'jin', animal: '용' },
  巳: { branch: '사', branchCode: 'sa', animal: '뱀' },
  午: { branch: '오', branchCode: 'o', animal: '말' },
  未: { branch: '미', branchCode: 'mi', animal: '양' },
  申: { branch: '신', branchCode: 'sin_b', animal: '원숭이' },
  酉: { branch: '유', branchCode: 'yu', animal: '닭' },
  戌: { branch: '술', branchCode: 'sul', animal: '개' },
  亥: { branch: '해', branchCode: 'hae', animal: '돼지' }
};

function parseBirthDate(birthDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate || ''));
  if (!match) {
    throw new Error('birthDate must be in YYYY-MM-DD format.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error('birthDate is out of range.');
  }

  return { year, month, day };
}

function parseBirthTime(birthTime) {
  if (birthTime === null || birthTime === undefined) {
    return null;
  }

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(birthTime));
  if (!match) {
    throw new Error('birthTime must be in HH:mm format or null.');
  }

  return {
    hour: Number(match[1]),
    minute: Number(match[2])
  };
}

function validateGender(gender) {
  if (gender === 'male' || gender === 'female') {
    return;
  }

  throw new Error('gender must be "male" or "female".');
}

function toPillar(stemChar, branchChar) {
  const stemInfo = STEM_MAP[stemChar];
  const branchInfo = BRANCH_MAP[branchChar];

  if (!stemInfo || !branchInfo) {
    throw new Error(`Unknown stem/branch value: ${stemChar}${branchChar}`);
  }

  return {
    stem: stemInfo.stem,
    branch: branchInfo.branch,
    stemCode: stemInfo.stemCode,
    branchCode: branchInfo.branchCode
  };
}

function createLunarFromInput(parsedDate, parsedTime, calendarType) {
  const { year, month, day } = parsedDate;

  if (calendarType === 'solar') {
    if (parsedTime) {
      return Solar.fromYmdHms(year, month, day, parsedTime.hour, parsedTime.minute, 0).getLunar();
    }
    return Solar.fromYmd(year, month, day).getLunar();
  }

  if (calendarType === 'lunar') {
    if (parsedTime) {
      return Lunar.fromYmdHms(year, month, day, parsedTime.hour, parsedTime.minute, 0);
    }
    return Lunar.fromYmd(year, month, day);
  }

  throw new Error('calendarType must be "solar" or "lunar".');
}

function calculateSaju(input) {
  const { birthDate, calendarType, birthTime, gender } = input || {};

  const parsedDate = parseBirthDate(birthDate);
  const parsedTime = parseBirthTime(birthTime);
  validateGender(gender);
  const lunar = createLunarFromInput(parsedDate, parsedTime, calendarType);
  const eightChar = lunar.getEightChar();

  const yearPillar = toPillar(eightChar.getYearGan(), eightChar.getYearZhi());
  const monthPillar = toPillar(eightChar.getMonthGan(), eightChar.getMonthZhi());
  const dayPillar = toPillar(eightChar.getDayGan(), eightChar.getDayZhi());
  const hourPillar = parsedTime
    ? toPillar(eightChar.getTimeGan(), eightChar.getTimeZhi())
    : null;

  const dayStemInfo = STEM_MAP[eightChar.getDayGan()];
  const zodiacInfo = BRANCH_MAP[eightChar.getYearZhi()];

  return {
    fourPillars: {
      year: yearPillar,
      month: monthPillar,
      day: dayPillar,
      hour: hourPillar
    },
    dayStem: dayStemInfo.stemCode,
    dayElement: dayStemInfo.element,
    zodiacAnimal: zodiacInfo.animal,
    zodiacBranch: zodiacInfo.branchCode
  };
}

module.exports = {
  calculateSaju
};
