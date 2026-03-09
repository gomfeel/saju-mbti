# Database Schema Design
사주팔자 + MBTI 관계 분석 서비스 — PostgreSQL 기준

---

## 1. 데이터 모델 개요

이 서비스의 데이터는 크게 **4개 도메인**으로 나뉩니다.

| 도메인 | 설명 | 관련 테이블 |
|--------|------|-------------|
| **방(Room)** | 모임방 생성·관리·설정 | `rooms` |
| **참여자(Participant)** | 방에 참여한 사용자 정보 | `participants` |
| **개인 분석(Individual)** | 참여자별 사주+MBTI 종합 성향 분석 | `individual_analyses` |
| **관계 분석(Relationship)** | 팀·조합·쌍별 궁합 분석 | `room_team_analyses`, `room_team_category_scores`, `pair_compatibilities`, `combination_analyses`, `combination_members` |

총 **8개 테이블**로 구성됩니다.

---

## 2. 테이블 상세 스키마

### 2-1. rooms (모임방)

방 생성 시 만들어지는 핵심 테이블입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK, 방 고유 ID (= roomId) |
| `name` | `VARCHAR(50)` | NOT NULL | `'우리 모임 궁합방'` | 방 이름 |
| `pin_hash` | `VARCHAR(255)` | NOT NULL | — | PIN 해시값 (bcrypt 등) |
| `host_participant_id` | `UUID` | NULL | — | 방장 참여자 FK (방 생성 후 UPDATE) |
| `participant_count` | `SMALLINT` | NOT NULL | `1` | 현재 참여 인원 (캐시용, max 10) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 생성 시각 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 수정 시각 |

- **PK**: `id`
- **FK**: `host_participant_id` → `participants(id)` ON DELETE SET NULL
- **CHECK**: `participant_count BETWEEN 0 AND 10`

> **기획자 참고**: `pin_hash`는 사용자가 입력한 4자리 PIN을 암호화해서 저장하는 컬럼입니다. 비밀번호를 평문으로 저장하면 보안에 취약하기 때문에, 개발자가 bcrypt 같은 암호화 알고리즘으로 변환한 값을 저장합니다. PIN 인증 시에는 사용자가 입력한 값을 같은 방식으로 변환해서 비교합니다.

---

### 2-2. participants (참여자)

방에 참여한 각 사용자의 입력 정보를 저장합니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `room_id` | `UUID` | NOT NULL | — | FK → rooms |
| `name` | `VARCHAR(30)` | NOT NULL | — | 이름 (공개) |
| `birth_date` | `DATE` | NOT NULL | — | 생년월일 (비공개) |
| `calendar_type` | `VARCHAR(5)` | NOT NULL | `'solar'` | 양력/음력 (`solar` / `lunar`) |
| `birth_time` | `VARCHAR(5)` | NULL | — | 출생 시간, 예: `'13:00'` (비공개, 선택) |
| `gender` | `VARCHAR(6)` | NOT NULL | — | 성별 (`male` / `female`) |
| `mbti` | `VARCHAR(4)` | NOT NULL | — | MBTI 유형 (공개) |
| `zodiac_animal` | `VARCHAR(10)` | NULL | — | 띠 (서버에서 생년 기반 자동 계산) |
| `is_host` | `BOOLEAN` | NOT NULL | `FALSE` | 방장 여부 |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 참여 시각 |

- **PK**: `id`
- **FK**: `room_id` → `rooms(id)` ON DELETE CASCADE
- **UNIQUE**: (`room_id`, `name`) — 같은 방 내 동일 이름 방지
- **CHECK**: `calendar_type IN ('solar', 'lunar')`
- **CHECK**: `gender IN ('male', 'female')`
- **CHECK**: `mbti ~ '^[EI][SN][TF][JP]$'` (MBTI 형식 검증)

> **기획자 참고**: `zodiac_animal`(띠)은 사용자가 직접 입력하는 게 아니라, 생년월일을 기반으로 서버가 자동으로 계산해서 넣어주는 값입니다. UI의 네트워크 노드 안에 띠 이미지를 표시할 때 이 값을 사용합니다.

---

### 2-3. individual_analyses (개인 분석 결과)

참여자 분석 탭에서 보여주는 개인별 사주+MBTI 종합 분석 결과입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `participant_id` | `UUID` | NOT NULL | — | FK → participants (1:1) |
| `summary_title` | `VARCHAR(30)` | NOT NULL | — | 한줄 성향 타이틀 (예: "조용한 리더형") |
| `personality_summary` | `TEXT` | NOT NULL | — | 사주+MBTI 종합 성향 |
| `strengths` | `TEXT` | NOT NULL | — | 강점 |
| `weaknesses` | `TEXT` | NOT NULL | — | 약점 |
| `romance_style` | `TEXT` | NOT NULL | — | 연애 성향 |
| `social_style` | `TEXT` | NOT NULL | — | 대인관계 스타일 |
| `conflict_triggers` | `TEXT` | NOT NULL | — | 갈등 유발 포인트 |
| `team_role` | `VARCHAR(50)` | NOT NULL | — | 팀에서 맡기 좋은 역할 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 생성 시각 |

- **PK**: `id`
- **FK**: `participant_id` → `participants(id)` ON DELETE CASCADE
- **UNIQUE**: `participant_id` (참여자 1명당 분석 결과 1건)

> **기획자 참고**: 이 테이블은 참여자 분석 탭의 카드 한 장에 해당합니다. 참여자가 정보를 입력하면 서버(또는 AI)가 사주+MBTI를 분석해서 이 테이블에 결과를 저장하고, 이후 화면에서 읽어와 보여줍니다.

---

### 2-4. room_team_analyses (방 전체 팀 분석)

메인 탭 + 모임 분석 탭에서 사용하는 방 전체 팀 단위 분석 결과입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `room_id` | `UUID` | NOT NULL | — | FK → rooms (1:1) |
| `overall_score` | `SMALLINT` | NOT NULL | — | 팀 종합 궁합 점수 (0~100) |
| `one_liner` | `VARCHAR(100)` | NOT NULL | — | 한줄평 (예: "알면 알수록 빠져드는 조합") |
| `team_summary` | `TEXT` | NOT NULL | — | 팀 종합 분석 결과 |
| `best_pair_a_id` | `UUID` | NULL | — | 베스트 조합 참여자 A |
| `best_pair_b_id` | `UUID` | NULL | — | 베스트 조합 참여자 B |
| `worst_pair_a_id` | `UUID` | NULL | — | 워스트 조합 참여자 A |
| `worst_pair_b_id` | `UUID` | NULL | — | 워스트 조합 참여자 B |
| `team_vibe` | `TEXT` | NULL | — | 팀 전체 분위기 (모임 분석 탭) |
| `role_distribution` | `JSONB` | NULL | — | 역할 분포 비율 (모임 분석 탭) |
| `collaboration_points` | `TEXT` | NULL | — | 잘 맞는 협업 포인트 |
| `conflict_risks` | `TEXT` | NULL | — | 충돌 가능 지점 |
| `synergy_tip` | `TEXT` | NULL | — | 시너지 팁 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 생성 시각 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 갱신 시각 |

- **PK**: `id`
- **FK**: `room_id` → `rooms(id)` ON DELETE CASCADE
- **FK**: `best_pair_a_id` → `participants(id)` ON DELETE SET NULL
- **FK**: `best_pair_b_id` → `participants(id)` ON DELETE SET NULL
- **FK**: `worst_pair_a_id` → `participants(id)` ON DELETE SET NULL
- **FK**: `worst_pair_b_id` → `participants(id)` ON DELETE SET NULL
- **UNIQUE**: `room_id`
- **CHECK**: `overall_score BETWEEN 0 AND 100`

> **기획자 참고**: `role_distribution`은 JSONB 타입인데, 이건 {"사고형": 40, "행동형": 60}처럼 유연한 형태의 데이터를 저장할 수 있는 JSON 형식 컬럼입니다. 역할 분포처럼 항목 수가 유동적인 데이터를 저장하기에 적합합니다. 참여자가 추가/삭제될 때마다 이 테이블의 데이터가 다시 계산(갱신)됩니다.

---

### 2-5. room_team_category_scores (팀 항목별 점수)

메인 탭의 5개 분석 항목(대화 궁합, 감정 조화도 등) 각각의 점수와 설명입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `team_analysis_id` | `UUID` | NOT NULL | — | FK → room_team_analyses |
| `category` | `VARCHAR(20)` | NOT NULL | — | 항목 코드 |
| `score` | `SMALLINT` | NOT NULL | — | 항목 점수 (0~100) |
| `one_liner` | `VARCHAR(100)` | NOT NULL | — | 한줄 요약 |
| `description` | `TEXT` | NOT NULL | — | 상세 분석 |

- **PK**: `id`
- **FK**: `team_analysis_id` → `room_team_analyses(id)` ON DELETE CASCADE
- **UNIQUE**: (`team_analysis_id`, `category`)
- **CHECK**: `category IN ('conversation', 'emotion', 'role_balance', 'conflict_risk', 'stability')`
- **CHECK**: `score BETWEEN 0 AND 100`

**category 코드 매핑**:

| 코드 | 화면 표시명 |
|------|-------------|
| `conversation` | 대화 궁합 |
| `emotion` | 감정 조화도 |
| `role_balance` | 역할 균형 |
| `conflict_risk` | 갈등 위험도 |
| `stability` | 관계 안정성 |

---

### 2-6. pair_compatibilities (1:1 쌍별 궁합)

같은 방 내 두 참여자 간의 관계 궁합입니다. 네트워크 시각화의 관계선 데이터로 사용됩니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `room_id` | `UUID` | NOT NULL | — | FK → rooms |
| `participant_a_id` | `UUID` | NOT NULL | — | FK → participants (ID가 작은 쪽) |
| `participant_b_id` | `UUID` | NOT NULL | — | FK → participants (ID가 큰 쪽) |
| `compatibility_score` | `SMALLINT` | NOT NULL | — | 궁합 점수 (0~100) |
| `relationship_level` | `SMALLINT` | NOT NULL | — | 관계 등급 (1~5) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 생성 시각 |

- **PK**: `id`
- **FK**: `room_id` → `rooms(id)` ON DELETE CASCADE
- **FK**: `participant_a_id` → `participants(id)` ON DELETE CASCADE
- **FK**: `participant_b_id` → `participants(id)` ON DELETE CASCADE
- **UNIQUE**: (`room_id`, `participant_a_id`, `participant_b_id`)
- **CHECK**: `participant_a_id < participant_b_id` (중복 방지: A-B와 B-A가 같은 쌍)
- **CHECK**: `compatibility_score BETWEEN 0 AND 100`
- **CHECK**: `relationship_level BETWEEN 1 AND 5`

**relationship_level 매핑**:

| Level | 의미 | 네트워크 색상 | 선 두께 |
|-------|------|---------------|---------|
| 5 | 매우 좋음 | Blue | 굵음 |
| 4 | 좋음 | Green | 보통+ |
| 3 | 보통 | Gray | 보통 |
| 2 | 갈등 가능 | Orange | 얇은+ |
| 1 | 충돌 위험 | Red | 얇음 |

> **기획자 참고**: `participant_a_id < participant_b_id` 규칙은 "A↔B 궁합"과 "B↔A 궁합"이 중복 저장되는 것을 막기 위한 장치입니다. 예를 들어 김철수-이영희 궁합은 항상 ID가 작은 쪽이 A, 큰 쪽이 B로 저장됩니다.

---

### 2-7. combination_analyses (조합 궁합 결과)

조합 궁합 탭에서 2~4명을 선택했을 때 생성되는 종합 결과입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `id` | `UUID` | NOT NULL | `gen_random_uuid()` | PK |
| `room_id` | `UUID` | NOT NULL | — | FK → rooms |
| `member_hash` | `VARCHAR(255)` | NOT NULL | — | 선택 멤버 조합의 해시 (캐시 키) |
| `overall_score` | `SMALLINT` | NOT NULL | — | 종합 궁합 점수 |
| `relationship_keyword` | `VARCHAR(50)` | NOT NULL | — | 관계 키워드 (예: "서로를 빛나게 하는 관계") |
| `good_points` | `TEXT` | NOT NULL | — | 잘 맞는 포인트 |
| `conflict_points` | `TEXT` | NOT NULL | — | 갈등 포인트 |
| `together_vibe` | `TEXT` | NOT NULL | — | 함께 있을 때의 분위기 |
| `recommended_type` | `VARCHAR(20)` | NOT NULL | — | 추천 관계 유형 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | 생성 시각 |

- **PK**: `id`
- **FK**: `room_id` → `rooms(id)` ON DELETE CASCADE
- **UNIQUE**: (`room_id`, `member_hash`)
- **CHECK**: `overall_score BETWEEN 0 AND 100`
- **CHECK**: `recommended_type IN ('friend', 'lover', 'coworker')`

> **기획자 참고**: `member_hash`는 선택한 멤버 조합을 식별하는 값입니다. 예를 들어 A+B+C를 선택한 결과와 B+C+D를 선택한 결과는 서로 다른 조합이므로 각각 저장됩니다. 같은 조합을 다시 선택하면 이미 저장된 결과를 바로 보여줄 수 있어서 로딩이 빨라집니다(캐싱 효과).

---

### 2-8. combination_members (조합 궁합 멤버 연결)

어떤 조합 분석에 누가 포함되어 있는지를 연결하는 중간 테이블입니다.

| Column | Type | Nullable | Default | 설명 |
|--------|------|----------|---------|------|
| `combination_id` | `UUID` | NOT NULL | — | FK → combination_analyses |
| `participant_id` | `UUID` | NOT NULL | — | FK → participants |

- **PK**: (`combination_id`, `participant_id`) — 복합 PK
- **FK**: `combination_id` → `combination_analyses(id)` ON DELETE CASCADE
- **FK**: `participant_id` → `participants(id)` ON DELETE CASCADE

> **기획자 참고**: 이 테이블은 "다대다 관계"를 표현합니다. 하나의 조합 분석에 여러 참여자가 포함되고, 한 참여자가 여러 조합에 포함될 수 있기 때문에 이런 연결 테이블이 필요합니다. 화면에서는 보이지 않지만 데이터 조회 시 "이 조합에 누가 포함됐는지" 알려주는 역할입니다.

---

## 3. 인덱스 추천

| 테이블 | 인덱스 | 타입 | 사용 용도 |
|--------|--------|------|-----------|
| `participants` | `(room_id)` | B-Tree | 방별 참여자 목록 조회 |
| `participants` | `(room_id, is_host)` | B-Tree + WHERE is_host=true | 방장 빠른 조회 |
| `individual_analyses` | `(participant_id)` | Unique (이미 존재) | 개인 분석 결과 조회 |
| `room_team_analyses` | `(room_id)` | Unique (이미 존재) | 방별 팀 분석 조회 |
| `room_team_category_scores` | `(team_analysis_id)` | B-Tree | 팀 분석별 항목 점수 일괄 조회 |
| `pair_compatibilities` | `(room_id)` | B-Tree | 방 내 전체 쌍별 궁합 조회 (네트워크) |
| `pair_compatibilities` | `(participant_a_id)` | B-Tree | 특정 인물 관련 궁합 조회 |
| `pair_compatibilities` | `(participant_b_id)` | B-Tree | 특정 인물 관련 궁합 조회 |
| `combination_analyses` | `(room_id, member_hash)` | Unique (이미 존재) | 조합 캐시 조회 |
| `combination_members` | `(participant_id)` | B-Tree | 특정 참여자 포함 조합 조회 |

> **기획자 참고**: 인덱스는 책의 목차와 비슷합니다. DB가 데이터를 찾을 때 전체를 처음부터 훑지 않고, 인덱스를 보고 원하는 데이터가 어디 있는지 빠르게 찾아갑니다. 자주 검색하는 컬럼에 인덱스를 걸어두면 화면 로딩이 빨라집니다.

---

## 4. ERD 구조 설명

### 테이블 간 관계 요약

```
rooms ─────────────────── 1:N ──── participants
  │                                    │
  │ 1:1                                │ 1:1
  ▼                                    ▼
room_team_analyses              individual_analyses
  │
  │ 1:N
  ▼
room_team_category_scores


rooms ──── 1:N ──── pair_compatibilities
                        │
              participants (A) ◄─┘
              participants (B) ◄─┘


rooms ──── 1:N ──── combination_analyses ──── N:M ──── participants
                                          (via combination_members)
```

### 관계 상세

| 관계 | 설명 |
|------|------|
| `rooms` → `participants` | 1:N — 한 방에 최대 10명 참여 |
| `rooms` → `room_team_analyses` | 1:1 — 방 1개당 팀 분석 1건 |
| `room_team_analyses` → `room_team_category_scores` | 1:N — 팀 분석 1건당 5개 항목 점수 |
| `participants` → `individual_analyses` | 1:1 — 참여자 1명당 개인 분석 1건 |
| `rooms` → `pair_compatibilities` | 1:N — 방 내 모든 쌍의 궁합 (최대 45쌍 = 10C2) |
| `pair_compatibilities` → `participants` | N:1 × 2 — 각 궁합은 참여자 2명을 참조 |
| `rooms` → `combination_analyses` | 1:N — 방 내 여러 조합 결과 |
| `combination_analyses` ↔ `participants` | N:M — 조합과 참여자 다대다 (중간 테이블: `combination_members`) |
| `rooms` → `rooms.host_participant_id` | N:1 — 방장이 누구인지 참여자 참조 |

---

## 5. 화면 ↔ 테이블 매핑

어떤 화면이 어떤 테이블의 데이터를 사용하는지 정리한 표입니다.

| 화면 (탭) | 사용 테이블 | 주요 데이터 |
|-----------|-------------|-------------|
| **방 메인 (상단)** | `rooms`, `participants` | 방 이름, 참여 인원, 참여자 목록 |
| **메인 탭 — 종합 점수** | `room_team_analyses` | 종합 점수, 한줄평, 베스트/워스트 |
| **메인 탭 — 네트워크** | `participants`, `pair_compatibilities` | 노드(참여자), 관계선(쌍별 궁합) |
| **메인 탭 — 항목별 분석** | `room_team_category_scores` | 5개 항목 점수 + 설명 |
| **조합 궁합 탭** | `combination_analyses`, `combination_members`, `participants` | 선택 조합 결과 |
| **모임 분석 탭** | `room_team_analyses`, `room_team_category_scores`, `pair_compatibilities` | 팀 상세 분석 |
| **참여자 분석 탭** | `participants`, `individual_analyses` | 개인별 카드 |
| **방 설정** | `rooms`, `participants` | PIN 인증, 참여자 삭제 |

---

## 6. 데이터 갱신 규칙

| 이벤트 | 갱신 대상 |
|--------|-----------|
| 새 참여자 입력 완료 | `participants` INSERT → `individual_analyses` INSERT → `pair_compatibilities` INSERT (기존 모든 멤버와 쌍 생성) → `room_team_analyses` UPDATE (재계산) → `room_team_category_scores` UPDATE (재계산) → `rooms.participant_count` UPDATE |
| 참여자 삭제 (방장) | `participants` DELETE → CASCADE로 관련 데이터 자동 삭제 → `room_team_analyses` UPDATE (재계산) → `rooms.participant_count` UPDATE |
| 조합 궁합 조회 | `combination_analyses` + `combination_members` 존재 확인 → 없으면 INSERT / 있으면 캐시 반환 |
