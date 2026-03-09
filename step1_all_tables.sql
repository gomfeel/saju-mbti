-- ============================================================
-- 이음 — 전체 DB 세팅 (Part 1: 테이블 생성)
-- schema.sql + rule_engine_schema.sql 통합 + 컬럼 크기 수정
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- === 서비스 운영 테이블 ===

CREATE TABLE rooms (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name                  VARCHAR(50)  NOT NULL DEFAULT '우리 모임 궁합방',
    pin_hash              VARCHAR(255) NOT NULL,
    host_participant_id   UUID         NULL,
    participant_count     SMALLINT     NOT NULL DEFAULT 1,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rooms_participant_count CHECK (participant_count BETWEEN 0 AND 10)
);

CREATE TABLE participants (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id         UUID         NOT NULL,
    name            VARCHAR(30)  NOT NULL,
    birth_date      DATE         NOT NULL,
    calendar_type   VARCHAR(10)  NOT NULL DEFAULT 'solar',
    birth_time      VARCHAR(10)  NULL,
    gender          VARCHAR(10)  NOT NULL,
    mbti            VARCHAR(4)   NOT NULL,
    zodiac_animal   VARCHAR(20)  NULL,
    is_host         BOOLEAN      NOT NULL DEFAULT FALSE,
    joined_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_participants_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT uq_participants_room_name UNIQUE (room_id, name),
    CONSTRAINT chk_participants_calendar_type CHECK (calendar_type IN ('solar', 'lunar')),
    CONSTRAINT chk_participants_gender CHECK (gender IN ('male', 'female')),
    CONSTRAINT chk_participants_mbti CHECK (mbti ~ '^[EI][SN][TF][JP]$')
);

ALTER TABLE rooms ADD CONSTRAINT fk_rooms_host_participant
    FOREIGN KEY (host_participant_id) REFERENCES participants(id) ON DELETE SET NULL;

CREATE TABLE individual_analyses (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_id        UUID         NOT NULL UNIQUE,
    summary_title         VARCHAR(50)  NOT NULL,
    personality_summary   TEXT         NOT NULL,
    strengths             TEXT         NOT NULL,
    weaknesses            TEXT         NOT NULL,
    romance_style         TEXT         NOT NULL,
    social_style          TEXT         NOT NULL,
    conflict_triggers     TEXT         NOT NULL,
    team_role             VARCHAR(100) NOT NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_individual_participant FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE
);

CREATE TABLE room_team_analyses (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id               UUID         NOT NULL UNIQUE,
    overall_score         SMALLINT     NOT NULL,
    one_liner             VARCHAR(100) NOT NULL,
    team_summary          TEXT         NOT NULL,
    best_pair_a_id        UUID         NULL,
    best_pair_b_id        UUID         NULL,
    worst_pair_a_id       UUID         NULL,
    worst_pair_b_id       UUID         NULL,
    team_vibe             TEXT         NULL,
    role_distribution     JSONB        NULL,
    collaboration_points  TEXT         NULL,
    conflict_risks        TEXT         NULL,
    synergy_tip           TEXT         NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_team_analysis_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_team_best_a FOREIGN KEY (best_pair_a_id) REFERENCES participants(id) ON DELETE SET NULL,
    CONSTRAINT fk_team_best_b FOREIGN KEY (best_pair_b_id) REFERENCES participants(id) ON DELETE SET NULL,
    CONSTRAINT fk_team_worst_a FOREIGN KEY (worst_pair_a_id) REFERENCES participants(id) ON DELETE SET NULL,
    CONSTRAINT fk_team_worst_b FOREIGN KEY (worst_pair_b_id) REFERENCES participants(id) ON DELETE SET NULL,
    CONSTRAINT chk_team_overall_score CHECK (overall_score BETWEEN 0 AND 100)
);

CREATE TABLE room_team_category_scores (
    id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    team_analysis_id  UUID         NOT NULL,
    category          VARCHAR(30)  NOT NULL,
    score             SMALLINT     NOT NULL,
    one_liner         VARCHAR(100) NOT NULL,
    description       TEXT         NOT NULL,
    CONSTRAINT fk_category_team_analysis FOREIGN KEY (team_analysis_id) REFERENCES room_team_analyses(id) ON DELETE CASCADE,
    CONSTRAINT uq_category_per_team UNIQUE (team_analysis_id, category),
    CONSTRAINT chk_category_name CHECK (category IN ('conversation', 'emotion', 'role_balance', 'conflict_risk', 'stability')),
    CONSTRAINT chk_category_score CHECK (score BETWEEN 0 AND 100)
);

CREATE TABLE pair_compatibilities (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id               UUID         NOT NULL,
    participant_a_id      UUID         NOT NULL,
    participant_b_id      UUID         NOT NULL,
    compatibility_score   SMALLINT     NOT NULL,
    relationship_level    SMALLINT     NOT NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_pair_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_pair_participant_a FOREIGN KEY (participant_a_id) REFERENCES participants(id) ON DELETE CASCADE,
    CONSTRAINT fk_pair_participant_b FOREIGN KEY (participant_b_id) REFERENCES participants(id) ON DELETE CASCADE,
    CONSTRAINT uq_pair_per_room UNIQUE (room_id, participant_a_id, participant_b_id),
    CONSTRAINT chk_pair_order CHECK (participant_a_id < participant_b_id),
    CONSTRAINT chk_pair_score CHECK (compatibility_score BETWEEN 0 AND 100),
    CONSTRAINT chk_pair_level CHECK (relationship_level BETWEEN 1 AND 5)
);

CREATE TABLE combination_analyses (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id               UUID         NOT NULL,
    member_hash           VARCHAR(255) NOT NULL,
    overall_score         SMALLINT     NOT NULL,
    relationship_keyword  VARCHAR(100) NOT NULL,
    good_points           TEXT         NOT NULL,
    conflict_points       TEXT         NOT NULL,
    together_vibe         TEXT         NOT NULL,
    recommended_type      VARCHAR(30)  NOT NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_combination_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT uq_combination_hash UNIQUE (room_id, member_hash),
    CONSTRAINT chk_combination_score CHECK (overall_score BETWEEN 0 AND 100),
    CONSTRAINT chk_combination_type CHECK (recommended_type IN ('friend', 'lover', 'coworker'))
);

CREATE TABLE combination_members (
    combination_id  UUID  NOT NULL,
    participant_id  UUID  NOT NULL,
    PRIMARY KEY (combination_id, participant_id),
    CONSTRAINT fk_cm_combination FOREIGN KEY (combination_id) REFERENCES combination_analyses(id) ON DELETE CASCADE,
    CONSTRAINT fk_cm_participant FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE
);

-- === 분석 엔진 규칙 테이블 ===

CREATE TABLE five_elements (
    code        VARCHAR(10)  PRIMARY KEY,
    name_ko     VARCHAR(10)  NOT NULL UNIQUE,
    name_hanja  VARCHAR(10)  NOT NULL,
    energy_type VARCHAR(30)  NOT NULL,
    keyword     VARCHAR(100) NOT NULL,
    description TEXT         NOT NULL
);

CREATE TABLE element_relations (
    id              SERIAL       PRIMARY KEY,
    element_a       VARCHAR(10)  NOT NULL,
    element_b       VARCHAR(10)  NOT NULL,
    relation_type   VARCHAR(20)  NOT NULL,
    score_modifier  SMALLINT     NOT NULL DEFAULT 0,
    description     TEXT         NOT NULL,
    CONSTRAINT fk_er_element_a FOREIGN KEY (element_a) REFERENCES five_elements(code),
    CONSTRAINT fk_er_element_b FOREIGN KEY (element_b) REFERENCES five_elements(code),
    CONSTRAINT uq_element_pair UNIQUE (element_a, element_b),
    CONSTRAINT chk_relation_type CHECK (relation_type IN ('상생','상극','비화','설기','극아'))
);

CREATE TABLE heavenly_stems (
    code        VARCHAR(10)  PRIMARY KEY,
    name_ko     VARCHAR(10)  NOT NULL UNIQUE,
    name_hanja  VARCHAR(10)  NOT NULL,
    element     VARCHAR(10)  NOT NULL,
    yin_yang    VARCHAR(10)  NOT NULL,
    personality_keyword  VARCHAR(100) NOT NULL,
    personality_summary  TEXT         NOT NULL,
    CONSTRAINT fk_hs_element FOREIGN KEY (element) REFERENCES five_elements(code),
    CONSTRAINT chk_hs_yinyang CHECK (yin_yang IN ('yang','yin'))
);

CREATE TABLE earthly_branches (
    code            VARCHAR(10)  PRIMARY KEY,
    name_ko         VARCHAR(10)  NOT NULL UNIQUE,
    name_hanja      VARCHAR(10)  NOT NULL,
    element         VARCHAR(10)  NOT NULL,
    yin_yang        VARCHAR(10)  NOT NULL,
    zodiac_animal   VARCHAR(20)  NOT NULL UNIQUE,
    zodiac_emoji    VARCHAR(20)  NULL,
    month_number    SMALLINT     NULL,
    time_range      VARCHAR(30)  NULL,
    CONSTRAINT fk_eb_element FOREIGN KEY (element) REFERENCES five_elements(code),
    CONSTRAINT chk_eb_yinyang CHECK (yin_yang IN ('yang','yin'))
);

CREATE TABLE ten_gods (
    code             VARCHAR(20)  PRIMARY KEY,
    name_ko          VARCHAR(20)  NOT NULL UNIQUE,
    name_hanja       VARCHAR(20)  NOT NULL,
    category         VARCHAR(20)  NOT NULL,
    keyword          VARCHAR(100) NOT NULL,
    positive_trait   TEXT         NOT NULL,
    negative_trait   TEXT         NOT NULL,
    relationship_meaning TEXT     NOT NULL,
    CONSTRAINT chk_tg_category CHECK (category IN ('비겁','식상','재성','관성','인성'))
);

CREATE TABLE ten_god_rules (
    id              SERIAL       PRIMARY KEY,
    day_stem        VARCHAR(10)  NOT NULL,
    target_stem     VARCHAR(10)  NOT NULL,
    ten_god         VARCHAR(20)  NOT NULL,
    CONSTRAINT fk_tgr_day FOREIGN KEY (day_stem) REFERENCES heavenly_stems(code),
    CONSTRAINT fk_tgr_target FOREIGN KEY (target_stem) REFERENCES heavenly_stems(code),
    CONSTRAINT fk_tgr_god FOREIGN KEY (ten_god) REFERENCES ten_gods(code),
    CONSTRAINT uq_ten_god_rule UNIQUE (day_stem, target_stem)
);

CREATE TABLE zodiac_compatibilities (
    id              SERIAL       PRIMARY KEY,
    branch_a        VARCHAR(10)  NOT NULL,
    branch_b        VARCHAR(10)  NOT NULL,
    relation_type   VARCHAR(20)  NOT NULL,
    score_modifier  SMALLINT     NOT NULL DEFAULT 0,
    description     TEXT         NOT NULL,
    CONSTRAINT fk_zc_branch_a FOREIGN KEY (branch_a) REFERENCES earthly_branches(code),
    CONSTRAINT fk_zc_branch_b FOREIGN KEY (branch_b) REFERENCES earthly_branches(code),
    CONSTRAINT uq_zodiac_pair UNIQUE (branch_a, branch_b),
    CONSTRAINT chk_zodiac_relation CHECK (relation_type IN ('삼합','육합','방합','충','형','해','파','원진','보통'))
);

CREATE TABLE mbti_types (
    code                VARCHAR(4)   PRIMARY KEY,
    title               VARCHAR(50)  NOT NULL,
    summary             TEXT         NOT NULL,
    strengths           TEXT         NOT NULL,
    weaknesses          TEXT         NOT NULL,
    romance_style       TEXT         NOT NULL,
    social_style        TEXT         NOT NULL,
    conflict_style      TEXT         NOT NULL,
    team_role           VARCHAR(100) NOT NULL,
    energy_direction    VARCHAR(20)  NOT NULL,
    decision_style      VARCHAR(20)  NOT NULL,
    role_category       VARCHAR(20)  NOT NULL,
    CONSTRAINT chk_mbti_format CHECK (code ~ '^[EI][SN][TF][JP]$'),
    CONSTRAINT chk_energy CHECK (energy_direction IN ('외향적','내향적')),
    CONSTRAINT chk_decision CHECK (decision_style IN ('사고형','감정형')),
    CONSTRAINT chk_role_cat CHECK (role_category IN ('분석가','외교관','관리자','탐험가'))
);

CREATE TABLE mbti_compatibilities (
    id                  SERIAL       PRIMARY KEY,
    mbti_a              VARCHAR(4)   NOT NULL,
    mbti_b              VARCHAR(4)   NOT NULL,
    compatibility_score SMALLINT     NOT NULL,
    relationship_keyword VARCHAR(100) NOT NULL,
    good_points         TEXT         NOT NULL,
    conflict_points     TEXT         NOT NULL,
    advice              TEXT         NOT NULL,
    recommended_type    VARCHAR(30)  NOT NULL,
    CONSTRAINT fk_mc_mbti_a FOREIGN KEY (mbti_a) REFERENCES mbti_types(code),
    CONSTRAINT fk_mc_mbti_b FOREIGN KEY (mbti_b) REFERENCES mbti_types(code),
    CONSTRAINT uq_mbti_pair UNIQUE (mbti_a, mbti_b),
    CONSTRAINT chk_mbti_order CHECK (mbti_a <= mbti_b),
    CONSTRAINT chk_mc_score CHECK (compatibility_score BETWEEN 0 AND 100),
    CONSTRAINT chk_mc_type CHECK (recommended_type IN ('friend','lover','coworker','all'))
);

CREATE TABLE combined_personality_templates (
    id                  SERIAL       PRIMARY KEY,
    element             VARCHAR(10)  NOT NULL,
    energy_direction    VARCHAR(20)  NOT NULL,
    decision_style      VARCHAR(20)  NOT NULL,
    combined_title      VARCHAR(100) NOT NULL,
    personality_text    TEXT         NOT NULL,
    strengths_text      TEXT         NOT NULL,
    weaknesses_text     TEXT         NOT NULL,
    CONSTRAINT fk_cpt_element FOREIGN KEY (element) REFERENCES five_elements(code),
    CONSTRAINT uq_combined_template UNIQUE (element, energy_direction, decision_style),
    CONSTRAINT chk_cpt_energy CHECK (energy_direction IN ('외향적','내향적')),
    CONSTRAINT chk_cpt_decision CHECK (decision_style IN ('사고형','감정형'))
);

CREATE TABLE combined_compatibility_rules (
    id                  SERIAL       PRIMARY KEY,
    category            VARCHAR(30)  NOT NULL UNIQUE,
    saju_weight         SMALLINT     NOT NULL,
    mbti_weight         SMALLINT     NOT NULL,
    description         TEXT         NOT NULL,
    CONSTRAINT chk_ccr_weight_sum CHECK (saju_weight + mbti_weight = 100),
    CONSTRAINT chk_ccr_category CHECK (category IN ('overall','conversation','emotion','role_balance','conflict_risk','stability'))
);

CREATE TABLE interpretation_templates (
    id              SERIAL       PRIMARY KEY,
    template_type   VARCHAR(30)  NOT NULL,
    condition_key   VARCHAR(50)  NOT NULL,
    title_text      VARCHAR(100) NULL,
    body_text       TEXT         NOT NULL,
    icon_hint       VARCHAR(50)  NULL,
    CONSTRAINT uq_template UNIQUE (template_type, condition_key),
    CONSTRAINT chk_template_type CHECK (template_type IN (
        'team_one_liner','team_vibe','team_synergy_tip','pair_one_liner',
        'combination_vibe','score_range_comment','role_distribution','best_worst_comment'
    ))
);

CREATE TABLE romance_templates (
    id              SERIAL       PRIMARY KEY,
    element         VARCHAR(10)  NOT NULL,
    mbti_code       VARCHAR(4)   NOT NULL,
    romance_text    TEXT         NOT NULL,
    social_text     TEXT         NOT NULL,
    CONSTRAINT fk_rt_element FOREIGN KEY (element) REFERENCES five_elements(code),
    CONSTRAINT fk_rt_mbti FOREIGN KEY (mbti_code) REFERENCES mbti_types(code),
    CONSTRAINT uq_romance_template UNIQUE (element, mbti_code)
);

CREATE TABLE team_role_rules (
    id              SERIAL       PRIMARY KEY,
    role_code       VARCHAR(20)  NOT NULL,
    role_name       VARCHAR(50)  NOT NULL,
    role_icon       VARCHAR(50)  NULL,
    mbti_pattern    VARCHAR(20)  NULL,
    element_pattern VARCHAR(20)  NULL,
    priority        SMALLINT     NOT NULL DEFAULT 1,
    CONSTRAINT uq_team_role UNIQUE (role_code, mbti_pattern, element_pattern)
);

-- === INDEXES ===
CREATE INDEX idx_participants_room_id ON participants(room_id);
CREATE INDEX idx_participants_host ON participants(room_id) WHERE is_host = TRUE;
CREATE INDEX idx_category_scores_team ON room_team_category_scores(team_analysis_id);
CREATE INDEX idx_pair_room_id ON pair_compatibilities(room_id);
CREATE INDEX idx_pair_participant_a ON pair_compatibilities(participant_a_id);
CREATE INDEX idx_pair_participant_b ON pair_compatibilities(participant_b_id);
CREATE INDEX idx_cm_participant ON combination_members(participant_id);
CREATE INDEX idx_er_element_a ON element_relations(element_a);
CREATE INDEX idx_tgr_day_stem ON ten_god_rules(day_stem);
CREATE INDEX idx_zc_branch_a ON zodiac_compatibilities(branch_a);
CREATE INDEX idx_zc_branch_b ON zodiac_compatibilities(branch_b);
CREATE INDEX idx_mc_mbti_a ON mbti_compatibilities(mbti_a);
CREATE INDEX idx_mc_mbti_b ON mbti_compatibilities(mbti_b);
CREATE INDEX idx_it_type ON interpretation_templates(template_type);
CREATE INDEX idx_cpt_element ON combined_personality_templates(element);
CREATE INDEX idx_rt_element ON romance_templates(element);
CREATE INDEX idx_rt_mbti ON romance_templates(mbti_code);

-- === TRIGGERS ===
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rooms_updated_at BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_team_analyses_updated_at BEFORE UPDATE ON room_team_analyses FOR EACH ROW EXECUTE FUNCTION update_updated_at();
