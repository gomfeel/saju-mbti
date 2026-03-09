# Rule Engine Schema Design
사주팔자 + MBTI 관계 분석 서비스 — 분석 엔진용 규칙 테이블

---

## 0. 이 문서의 위치

```
DB 전체 구조
├── schema.sql              ← 서비스 운영용 (방, 참여자, 결과 저장)
├── db_schema.md            ← 운영용 스키마 설명 문서
├── erd_diagram.mermaid     ← 운영용 ERD
│
├── rule_engine_schema.sql  ← 🆕 분석 엔진용 (이 파일의 SQL)
└── rule_engine_schema.md   ← 🆕 분석 엔진 설명 문서 (이 문서)
```

서비스 운영용 테이블과 분석 엔진용 테이블은 **같은 데이터베이스** 안에 함께 존재합니다.

---

## 1. 전체 구조 한눈에 보기

```
사용자 입력 (생년월일 + MBTI)
        │
        ▼
  ┌─────────────────────────────────────────────────┐
  │  PART A. 사주 기초 데이터                         │
  │  ┌──────────────┐  ┌──────────────┐              │
  │  │ heavenly_    │  │ earthly_     │              │
  │  │ stems (천간)  │  │ branches(지지)│              │
  │  └──────┬───────┘  └──────┬───────┘              │
  │         │                  │                      │
  │         ▼                  ▼                      │
  │  ┌──────────────┐  ┌──────────────┐              │
  │  │ five_elements │  │ zodiac_      │              │
  │  │ (오행)        │  │ compat.(띠)   │              │
  │  └──────┬───────┘  └──────────────┘              │
  │         │                                         │
  │         ▼                                         │
  │  ┌──────────────┐  ┌──────────────┐              │
  │  │ element_     │  │ ten_god_     │              │
  │  │ relations    │  │ rules(십신)   │              │
  │  │ (오행관계)    │  │              │              │
  │  └──────────────┘  └──────────────┘              │
  └─────────────────────┬───────────────────────────┘
                        │
                        ▼
  ┌─────────────────────────────────────────────────┐
  │  PART B. MBTI 데이터                              │
  │  ┌──────────────┐  ┌──────────────┐              │
  │  │ mbti_types   │  │ mbti_        │              │
  │  │ (16유형)      │  │ compat.(궁합) │              │
  │  └──────────────┘  └──────────────┘              │
  └─────────────────────┬───────────────────────────┘
                        │
                        ▼
  ┌─────────────────────────────────────────────────┐
  │  PART C. 합산 규칙                                │
  │  ┌────────────────────┐  ┌───────────────────┐   │
  │  │ combined_          │  │ combined_         │   │
  │  │ personality_       │  │ compatibility_    │   │
  │  │ templates(성향합산)  │  │ rules(가중치)      │   │
  │  └────────────────────┘  └───────────────────┘   │
  └─────────────────────┬───────────────────────────┘
                        │
                        ▼
  ┌─────────────────────────────────────────────────┐
  │  PART D. 해석문 템플릿 + PART E. 팀 분석 규칙      │
  │  ┌──────────────┐  ┌──────────────┐              │
  │  │ interpret.   │  │ romance_     │              │
  │  │ templates    │  │ templates    │              │
  │  └──────────────┘  └──────────────┘              │
  │  ┌──────────────┐                                │
  │  │ team_role_   │                                │
  │  │ rules        │                                │
  │  └──────────────┘                                │
  └─────────────────────┬───────────────────────────┘
                        │
                        ▼
              운영용 테이블에 결과 저장
         (individual_analyses, pair_compatibilities 등)
```

---

## 2. 테이블 목록 요약

| 파트 | 테이블명 | 역할 | 대략 행 수 |
|------|---------|------|-----------|
| A | `five_elements` | 오행 5가지 기본 데이터 | 5 |
| A | `element_relations` | 오행 간 상생/상극 관계 | 25 |
| A | `heavenly_stems` | 천간 10개 성향 | 10 |
| A | `earthly_branches` | 지지 12개 + 띠 + 시간 | 12 |
| A | `ten_gods` | 십신 10개 해석 | 10 |
| A | `ten_god_rules` | 천간 쌍 → 십신 매핑 | 100 |
| A | `zodiac_compatibilities` | 띠 궁합 (삼합/충 등) | ~78 |
| B | `mbti_types` | MBTI 16유형 상세 해석 | 16 |
| B | `mbti_compatibilities` | MBTI 쌍별 궁합 | 136 |
| C | `combined_personality_templates` | 오행+MBTI 합산 성향 | 20 |
| C | `combined_compatibility_rules` | 항목별 가중치 설정 | 6 |
| D | `interpretation_templates` | 한줄평/분위기/팁 템플릿 | ~150 |
| D | `romance_templates` | 연애/대인관계 해석 | 80 |
| E | `team_role_rules` | 팀 역할 분류 규칙 | ~10 |

**총 14개 테이블**, 대략 **660개 행**의 기초 데이터가 필요합니다.

---

## 3. 테이블별 상세 설명

### PART A. 사주팔자 기초 데이터

#### A-1. five_elements (오행)

자연의 5가지 원소입니다. 사주팔자의 가장 기본 단위예요.

| code | name_ko | name_hanja | keyword |
|------|---------|-----------|---------|
| wood | 목 | 木 | 성장, 창의, 인자함 |
| fire | 화 | 火 | 열정, 표현, 예의 |
| earth | 토 | 土 | 안정, 신뢰, 포용 |
| metal | 금 | 金 | 결단, 정의, 강인함 |
| water | 수 | 水 | 지혜, 유연, 소통 |

> **기획자 참고**: 이 5개가 모든 사주 해석의 출발점입니다. 천간, 지지, 관계 해석이 전부 이 오행을 기반으로 합니다.

---

#### A-2. element_relations (오행 관계)

두 오행이 만나면 어떤 관계인지 정의합니다. **궁합 점수 계산의 핵심**입니다.

| element_a | element_b | relation_type | score_modifier | 쉬운 설명 |
|-----------|-----------|--------------|----------------|----------|
| wood | fire | 상생 | +15 | 나무가 불을 살려줌 (서로 도움) |
| wood | earth | 상극 | -10 | 나무가 흙의 양분을 빼앗음 (충돌) |
| wood | wood | 비화 | +5 | 같은 성질끼리 (친근함) |
| fire | metal | 상극 | -10 | 불이 쇠를 녹임 (충돌) |
| ... | ... | ... | ... | ... |

총 25개 행 (5 × 5)

> **기획자 참고**: `score_modifier`가 궁합 점수를 올리거나 내리는 값입니다. 상생이면 +15점, 상극이면 -10점 같은 식으로, 기본 점수 50에서 더하고 빼서 최종 사주 궁합 점수를 만듭니다.

---

#### A-3. heavenly_stems (천간)

사주의 글자 중 위쪽 글자 10개입니다.

| code | name_ko | element | yin_yang | personality_keyword |
|------|---------|---------|----------|-------------------|
| gap | 갑 | wood | yang | 리더십, 추진력, 정의감 |
| eul | 을 | wood | yin | 유연함, 적응력, 섬세함 |
| byeong | 병 | fire | yang | 열정, 자신감, 표현력 |
| jeong | 정 | fire | yin | 따뜻함, 배려, 감수성 |
| mu | 무 | earth | yang | 포용력, 신뢰, 묵직함 |
| gi | 기 | earth | yin | 세심함, 관찰력, 실용 |
| gyeong | 경 | metal | yang | 결단력, 원칙, 강인함 |
| sin | 신 | metal | yin | 정교함, 완벽주의, 예리 |
| im | 임 | water | yang | 지혜, 포용, 진취적 |
| gye | 계 | water | yin | 직관, 감성, 유연함 |

> **기획자 참고**: 사주에서 가장 중요한 글자는 "일간"(태어난 날의 천간)입니다. 이 일간이 곧 "나"를 대표하는 글자이고, 다른 글자들과의 관계를 통해 성향을 분석합니다.

---

#### A-4. earthly_branches (지지)

사주의 글자 중 아래쪽 글자 12개입니다. **띠**와 연결됩니다.

| code | name_ko | zodiac_animal | element | time_range |
|------|---------|--------------|---------|-----------|
| ja | 자 | 쥐 | water | 23:00~01:00 |
| chuk | 축 | 소 | earth | 01:00~03:00 |
| in | 인 | 호랑이 | wood | 03:00~05:00 |
| myo | 묘 | 토끼 | wood | 05:00~07:00 |
| jin | 진 | 용 | earth | 07:00~09:00 |
| sa | 사 | 뱀 | fire | 09:00~11:00 |
| o | 오 | 말 | fire | 11:00~13:00 |
| mi | 미 | 양 | earth | 13:00~15:00 |
| sin_b | 신 | 원숭이 | metal | 15:00~17:00 |
| yu | 유 | 닭 | metal | 17:00~19:00 |
| sul | 술 | 개 | earth | 19:00~21:00 |
| hae | 해 | 돼지 | water | 21:00~23:00 |

> **기획자 참고**: UI의 네트워크 노드 안에 들어가는 띠 이미지가 바로 이 `zodiac_animal` 값입니다. 그리고 `time_range`는 출생시간을 시주(時柱)로 변환할 때 사용합니다. 예를 들어 오후 2시에 태어났으면 13:00~15:00 범위에 해당하므로 "미시(未時)"가 됩니다.

---

#### A-5~6. ten_gods / ten_god_rules (십신)

내 일간과 다른 사람의 일간을 비교해서 "어떤 관계인지" 판별하는 테이블입니다.

**ten_gods** (10개 행):

| code | name_ko | category | keyword |
|------|---------|----------|---------|
| bigyeon | 비견 | 비겁 | 경쟁, 자존심, 독립 |
| geupjae | 겁재 | 비겁 | 도전, 승부욕, 추진 |
| siksin | 식신 | 식상 | 표현, 재능, 여유 |
| sanggwan | 상관 | 식상 | 창의, 자유, 반항 |
| pyeonjae | 편재 | 재성 | 사교, 활동, 투자 |
| jeongjae | 정재 | 재성 | 성실, 절약, 안정 |
| pyeongwan | 편관 | 관성 | 책임, 규율, 압박 |
| jeonggwan | 정관 | 관성 | 명예, 질서, 신뢰 |
| pyeonin | 편인 | 인성 | 탐구, 독창, 편협 |
| jeongin | 정인 | 인성 | 학습, 배려, 안정 |

**ten_god_rules** (100개 행): 내 일간이 '갑'이고 상대 일간이 '병'이면 → '식신' 관계, 이런 식으로 10 × 10 = 100개 매핑

> **기획자 참고**: 십신은 "두 사람이 만났을 때 어떤 에너지가 오가는지"를 알려줍니다. 비견이면 동등한 라이벌, 정인이면 서로 돌봐주는 관계, 상관이면 자유롭지만 부딪힐 수 있는 관계 등입니다.

---

#### A-7. zodiac_compatibilities (띠 궁합)

12띠 간의 전통적 궁합 관계입니다.

| 관계 유형 | 해당 띠 조합 (예시) | score_modifier | 의미 |
|----------|-------------------|----------------|------|
| 삼합 | 원숭이-쥐-용 | +20 | 최고의 궁합 |
| 육합 | 쥐-소 | +15 | 아주 좋은 궁합 |
| 방합 | 호랑이-토끼-용 | +10 | 좋은 궁합 |
| 충 | 쥐-말 | -20 | 정면 충돌 |
| 형 | 쥐-토끼 | -10 | 갈등 유발 |
| 해 | 쥐-양 | -5 | 사소한 마찰 |
| 보통 | 그 외 | 0 | 특별 관계 없음 |

---

### PART B. MBTI 데이터

#### B-1. mbti_types (16유형)

| code | title | role_category | energy_direction | decision_style |
|------|-------|--------------|-----------------|----------------|
| INTJ | 전략적 사색가 | 분석가 | 내향적 | 사고형 |
| ENFP | 열정적 탐험가 | 외교관 | 외향적 | 감정형 |
| ISFJ | 헌신적 수호자 | 관리자 | 내향적 | 감정형 |
| ... | ... | ... | ... | ... |

> **기획자 참고**: `energy_direction`과 `decision_style`은 PART C의 합산 템플릿과 연결됩니다. 오행 + 이 두 가지 축을 조합해서 최종 성향을 만들어냅니다.

---

#### B-2. mbti_compatibilities (MBTI 궁합)

136개 행 (16C2 + 동일유형 16)

| mbti_a | mbti_b | score | relationship_keyword |
|--------|--------|-------|---------------------|
| ENFP | INTJ | 85 | 환상의 보완 관계 |
| ENFP | ISFJ | 75 | 따뜻한 시너지 |
| INTJ | INTJ | 65 | 전략적 동맹 |
| ... | ... | ... | ... |

---

### PART C. 합산 규칙

#### C-1. combined_personality_templates (합산 성향)

오행(5) × 에너지방향(2) × 의사결정방식(2) = **20개** 조합

| element | energy_direction | decision_style | combined_title |
|---------|-----------------|----------------|---------------|
| wood | 외향적 | 사고형 | 돌파하는 전략가 |
| wood | 외향적 | 감정형 | 사람을 이끄는 성장형 리더 |
| wood | 내향적 | 사고형 | 조용한 혁신가 |
| fire | 외향적 | 감정형 | 열정적 분위기 메이커 |
| water | 내향적 | 사고형 | 깊이 있는 분석가 |
| ... | ... | ... | ... |

> **기획자 참고**: 이 20개 조합이 참여자 분석 탭에서 보여주는 `summary_title`("조용한 리더형" 같은 한줄 타이틀)의 원본입니다. 사용자의 일간 오행 + MBTI 유형을 보고 여기서 매칭되는 템플릿을 가져옵니다.

---

#### C-2. combined_compatibility_rules (가중치 설정)

| category | saju_weight | mbti_weight | 설명 |
|----------|------------|-------------|------|
| overall | 50 | 50 | 종합 궁합 |
| conversation | 30 | 70 | 대화 궁합 (MBTI 영향 큼) |
| emotion | 60 | 40 | 감정 조화도 (사주 영향 큼) |
| role_balance | 40 | 60 | 역할 균형 |
| conflict_risk | 55 | 45 | 갈등 위험도 |
| stability | 50 | 50 | 관계 안정성 |

> **기획자 참고**: 이 테이블이 "사주와 MBTI를 어떤 비율로 섞을지"를 정하는 설정값입니다. 예를 들어 대화 궁합은 MBTI가 70%로 더 크게 반영되는데, 실제 대화 스타일은 외향/내향 같은 MBTI 요소가 더 크게 작용하기 때문입니다. 이 비율은 나중에 서비스 운영하면서 조정할 수 있습니다.

---

### PART D. 해석문 템플릿

#### D-1. interpretation_templates (범용 해석문)

화면에 표시되는 다양한 텍스트들의 원본 저장소입니다.

| template_type | condition_key | title_text | 사용 화면 |
|--------------|--------------|-----------|----------|
| team_one_liner | score_81_100 | 운명이 이어준 환상 조합 | 메인 탭 |
| team_one_liner | score_41_60 | 알면 알수록 빠져드는 조합 | 메인 탭 |
| team_vibe | fire_dominant | 불꽃처럼 뜨겁고 에너지 넘치는 모임 | 모임 분석 탭 |
| team_synergy_tip | thinker_doer_mix | 사고형이 기획, 행동형이 실행하면 최고 | 모임 분석 탭 |
| score_range_comment | conversation_80_100 | 대화가 끊이지 않는 조합 | 메인 탭 항목별 |
| best_worst_comment | best | 이 두 사람은 서로를 빛나게 해요 | 메인 탭 |
| ... | ... | ... | ... |

---

#### D-2. romance_templates (연애/대인관계 해석)

오행(5) × MBTI(16) = **80개** 조합

| element | mbti_code | 예시 romance_text |
|---------|-----------|------------------|
| fire | ENFP | 열정적이고 자유로운 연애를 추구하며... |
| water | INTJ | 깊고 신중한 감정을 가지고 있어... |
| ... | ... | ... |

---

### PART E. 팀 분석 규칙

#### E-1. team_role_rules (팀 역할 분류)

참여자를 "사고형/행동형/분위기메이커" 등으로 자동 분류하는 규칙입니다.

| role_code | role_name | mbti_pattern | element_pattern |
|-----------|-----------|-------------|----------------|
| thinker | 사고형 (Thinkers) | __T_ | metal,water |
| doer | 행동형 (Doers) | __F_ | fire,wood |
| mood_maker | 분위기 메이커 | E_F_ | fire |
| planner | 기획형 | _N_J | earth,metal |
| supporter | 서포터형 | _S_J | earth |

> **기획자 참고**: `mbti_pattern`에서 `__T_`는 "3번째 글자가 T인 모든 MBTI"를 의미합니다 (INTP, INTJ, ISTP, ISTJ, ENTP, ENTJ, ESTP, ESTJ). 모임 분석 탭의 역할 분포 차트(사고형 40%, 행동형 60%)를 만들 때 이 규칙을 사용합니다.

---

## 4. 점수 계산 흐름 (서버 로직 참고)

실제 궁합 점수가 만들어지는 과정을 순서대로 설명합니다.

### 4-1. 개인 분석 생성

```
입력: 생년월일 + 출생시간 + MBTI

Step 1) 만세력 라이브러리로 사주 4기둥 계산
        → 년주(갑자), 월주(을축), 일주(병인), 시주(정묘)

Step 2) 일간(일주의 천간) 확인
        → heavenly_stems 테이블에서 성향 조회

Step 3) 일간의 오행 확인
        → five_elements 테이블에서 키워드 조회

Step 4) MBTI 정보 조회
        → mbti_types 테이블에서 성향 조회

Step 5) 오행 + MBTI 합산 성향 생성
        → combined_personality_templates에서 매칭 조회
        → romance_templates에서 연애/대인관계 조회

Step 6) 결과를 individual_analyses 테이블에 저장
```

### 4-2. 쌍별 궁합 계산

```
입력: 참여자 A의 사주 + 참여자 B의 사주 + 각각의 MBTI

Step 1) 사주 궁합 점수 계산 (기본 50점에서 시작)
  a) 일간끼리 오행 관계 조회 → element_relations.score_modifier 적용
  b) 일간끼리 십신 관계 조회 → ten_god_rules → ten_gods에서 해석
  c) 띠 궁합 조회 → zodiac_compatibilities.score_modifier 적용
  d) 위 보정값들을 합산 → 사주 궁합 점수 (0~100으로 클램프)

Step 2) MBTI 궁합 점수 조회
  → mbti_compatibilities.compatibility_score

Step 3) 항목별 합산
  → combined_compatibility_rules에서 가중치 조회
  → 최종 점수 = (사주점수 × 사주가중치 + MBTI점수 × MBTI가중치) / 100

Step 4) 관계 등급 판별
  → 0~20: 1(충돌위험), 21~40: 2(갈등가능), 41~60: 3(보통),
    61~80: 4(좋음), 81~100: 5(매우좋음)

Step 5) 결과를 pair_compatibilities 테이블에 저장
```

### 4-3. 팀 분석 생성

```
입력: 방 내 모든 pair_compatibilities + 모든 participants

Step 1) 전체 쌍별 점수의 평균 → 팀 종합 점수

Step 2) 점수대별 한줄평 조회
  → interpretation_templates (team_one_liner) 매칭

Step 3) 역할 분포 계산
  → team_role_rules로 각 참여자 역할 분류
  → 비율 계산 → JSONB로 저장

Step 4) 베스트/워스트 조합 추출
  → pair_compatibilities에서 최고/최저 점수 쌍

Step 5) 5개 항목별 점수 계산
  → 각 항목별 가중치로 개별 계산
  → room_team_category_scores에 저장

Step 6) 결과를 room_team_analyses 테이블에 저장
```

---

## 5. 테이블 간 관계 (ERD)

```
five_elements ←─── heavenly_stems
      │              │
      │              └──── ten_god_rules ──── ten_gods
      │
      ├─── element_relations
      │
      └─── earthly_branches ──── zodiac_compatibilities


mbti_types ──── mbti_compatibilities


five_elements ─┐
               ├── combined_personality_templates
mbti_types ────┘

combined_compatibility_rules (독립 설정 테이블)

interpretation_templates (독립 템플릿 테이블)

romance_templates ──── five_elements + mbti_types

team_role_rules (독립 규칙 테이블)
```

---

## 6. 초기 데이터 준비 가이드

이 규칙 테이블들은 서비스 시작 전에 데이터를 채워넣어야 합니다.

| 테이블 | 데이터 출처 | 작업 방식 |
|--------|-----------|----------|
| five_elements | 사주 기본 이론 (고정) | 5개 직접 입력 |
| element_relations | 사주 기본 이론 (고정) | 25개 직접 입력 |
| heavenly_stems | 사주 기본 이론 (고정) | 10개 직접 입력 |
| earthly_branches | 사주 기본 이론 (고정) | 12개 직접 입력 |
| ten_gods | 사주 기본 이론 (고정) | 10개 직접 입력 |
| ten_god_rules | 사주 규칙 (고정) | 100개 직접 입력 |
| zodiac_compatibilities | 사주 전통 이론 (고정) | ~78개 직접 입력 |
| mbti_types | MBTI 이론 참고 | 16개 — Claude로 생성 추천 |
| mbti_compatibilities | MBTI 궁합 참고 | 136개 — Claude로 생성 추천 |
| combined_personality_templates | 서비스 고유 콘텐츠 | 20개 — Claude로 생성 추천 |
| combined_compatibility_rules | 기획 판단 | 6개 직접 입력 |
| interpretation_templates | 서비스 고유 콘텐츠 | ~150개 — Claude로 생성 추천 |
| romance_templates | 서비스 고유 콘텐츠 | 80개 — Claude로 생성 추천 |
| team_role_rules | 기획 판단 | ~10개 직접 입력 |

**"Claude로 생성 추천"** 항목은 Claude에게 한 번만 부탁하면 됩니다. INSERT SQL문 형태로 받아서 DB에 넣으면 이후 비용 없이 계속 사용 가능합니다.

---

## 7. 운영용 스키마와의 연결 관계

| 이 규칙 테이블 | → 사용되는 곳 → | 운영용 테이블 |
|--------------|----------------|-------------|
| heavenly_stems + five_elements | 개인 성향 계산 | → individual_analyses |
| element_relations + zodiac_compat. | 사주 궁합 계산 | → pair_compatibilities |
| mbti_compatibilities | MBTI 궁합 계산 | → pair_compatibilities |
| combined_compatibility_rules | 합산 점수 계산 | → pair_compatibilities, room_team_analyses |
| combined_personality_templates | 성향 타이틀 생성 | → individual_analyses.summary_title |
| interpretation_templates | 한줄평/분위기 매칭 | → room_team_analyses.one_liner 등 |
| romance_templates | 연애/대인관계 해석 | → individual_analyses |
| team_role_rules | 역할 분포 계산 | → room_team_analyses.role_distribution |
