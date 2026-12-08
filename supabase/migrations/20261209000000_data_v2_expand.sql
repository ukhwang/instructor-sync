-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 1단계 — 스키마 확장 (추가만, 삭제·이름 변경 없음)
--
-- 근거: docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md §2
-- 우선 기준: AGENTS.md > docs/DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md > 계획서
--
-- 이 파일이 하는 일
--  * 13개 논리 테이블 중 신규 7개: centers, body_parts(+시드), exercise_body_parts,
--    member_conditions, workouts, workout_items, risk_alerts
--  * 기존 테이블 칸 추가: profiles/members.center_id, lessons.precheck_*,
--    homework.ends_on·plan_state, homework_items.exercise_id·주기·시작/중단일,
--    exercise_catalog.center_id·측정 단위·개선 방향·평가 여부
--  * RLS·권한: 신규 테이블 전부 RLS. 강사는 자기 소유 행만 읽는다.
--    workouts / workout_items / risk_alerts / member_conditions 의 쓰기는
--    SECURITY DEFINER RPC(20261209010000) 로만 연다 — 테이블 직접 쓰기 권한은 주지 않는다.
--    (계획서 §2-3 의 "select/insert/update" 보다 좁게 잡았다. 소유권 재확인은 각 RPC 가 한다.)
--  * 신규 테이블은 회원(토큰)이 직접 접근하지 않는다. anon 은 아무 권한도 없다.
--
-- 운영 Supabase 에는 적용하지 않는다. 로컬 PGlite 검증만 한다.
-- 롤백: supabase/migrations/rollback/20261209000000_data_v2_expand.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 0. 부모 UNIQUE (복합 FK 로 소유권을 묶기 위해) ────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_id_trainer_key') THEN
    ALTER TABLE public.homework
      ADD CONSTRAINT homework_id_trainer_key UNIQUE (id, trainer_id);
  END IF;
END $$;

-- ── 1. 센터 (Where) ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.centers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  address    text CHECK (address IS NULL OR char_length(address) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS center_id uuid REFERENCES public.centers(id) ON DELETE SET NULL;
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS center_id uuid REFERENCES public.centers(id) ON DELETE SET NULL;

-- 정책에서 호출하는 "내 센터" 조회. 정책 식은 호출자 권한으로 실행되므로
-- profiles 직접 조회 대신 SECURITY DEFINER 도우미를 쓴다(로컬·운영 권한 차이 제거).
CREATE OR REPLACE FUNCTION public.data_v2_current_center()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.center_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())
$$;
REVOKE ALL ON FUNCTION public.data_v2_current_center() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.data_v2_current_center() TO authenticated;

-- ── 2. 신체 부위 코드·트리 (What 의 공통 언어) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.body_parts (
  id           text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  parent_id    text REFERENCES public.body_parts(id) ON DELETE RESTRICT,
  name         text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  model_region text CHECK (model_region IS NULL OR char_length(model_region) <= 40),
  sort_order   smallint,
  CONSTRAINT body_parts_not_own_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

INSERT INTO public.body_parts (id, parent_id, name, model_region, sort_order) VALUES
  ('upper',      NULL,      '상체',        'upper',      10),
  ('lower',      NULL,      '하체',        'lower',      20),
  ('trunk',      NULL,      '몸통',        'trunk',      30),
  ('neck',       'upper',   '목',          'upper',      11),
  ('shoulder',   'upper',   '어깨',        'upper',      12),
  ('elbow',      'upper',   '팔꿈치',      'upper',      13),
  ('wrist',      'upper',   '손목',        'upper',      14),
  ('upper_back', 'upper',   '등 상부',     'trunk',      15),
  ('lower_back', 'trunk',   '허리',        'trunk',      31),
  ('hip',        'lower',   '골반·고관절', 'lower',      21),
  ('knee',       'lower',   '무릎',        'lower',      22),
  ('ankle',      'lower',   '발목',        'lower',      23),
  ('foot',       'lower',   '발',          'lower',      24)
ON CONFLICT (id) DO NOTHING;

-- 동작_부위 (M:N, 추천·검색용)
CREATE TABLE IF NOT EXISTS public.exercise_body_parts (
  exercise_id  uuid NOT NULL REFERENCES public.exercise_catalog(id) ON DELETE CASCADE,
  body_part_id text NOT NULL REFERENCES public.body_parts(id) ON DELETE RESTRICT,
  role         text NOT NULL CHECK (role IN ('strengthen', 'release', 'mobility')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (exercise_id, body_part_id)
);
CREATE INDEX IF NOT EXISTS exercise_body_parts_body_part_idx
  ON public.exercise_body_parts (body_part_id, role);

-- ── 3. 회원 몸 상태 (회원의 위크, 민감정보) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.member_conditions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_id      uuid NOT NULL,
  seq            integer NOT NULL CHECK (seq > 0),
  body_part_id   text NOT NULL REFERENCES public.body_parts(id) ON DELETE RESTRICT,
  side           text CHECK (side IN ('L', 'R', 'B')),
  condition_kind text NOT NULL CHECK (condition_kind IN ('pain', 'post_op', 'rom_limit', 'weakness')),
  severity       text NOT NULL CHECK (severity IN ('mild', 'moderate', 'severe')),
  started_on     date,
  resolved_on    date,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_conditions_member_seq_key UNIQUE (member_id, seq),
  CONSTRAINT member_conditions_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT member_conditions_resolved_chk
    CHECK (resolved_on IS NULL OR started_on IS NULL OR resolved_on >= started_on)
);
CREATE INDEX IF NOT EXISTS member_conditions_member_idx
  ON public.member_conditions (member_id, resolved_on);

-- ── 4. 운동 (How ②, 하루 한 줄) ─────────────────────────────────────────────
-- 계정 삭제 정책: trainer_id 는 CASCADE(본인 데이터). coach_trainer_id·reviewed_by 는
-- 기본(NO ACTION)이라, 다른 강사의 수업을 지도·확인한 기록이 남아 있으면 그 계정 삭제가
-- 막힌다(기록 보존 우선). 계정을 지우려면 먼저 기록을 이관한다.
CREATE TABLE IF NOT EXISTS public.workouts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  homework_id     uuid NOT NULL,
  performed_on    date NOT NULL,
  kind            text NOT NULL CHECK (kind IN ('class', 'home')),
  coach_trainer_id uuid REFERENCES auth.users(id),
  lesson_id       uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
  feel            text CHECK (feel IN ('good', 'uneasy', 'hurt')),
  member_note     text CHECK (member_note IS NULL OR char_length(member_note) <= 500),
  trainer_comment text CHECK (trainer_comment IS NULL OR char_length(trainer_comment) <= 300),
  reviewed_by     uuid REFERENCES auth.users(id),
  reviewed_at     timestamptz,
  request_id      uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workouts_homework_owner_fk FOREIGN KEY (homework_id, trainer_id)
    REFERENCES public.homework (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT workouts_day_key UNIQUE (homework_id, performed_on, kind),
  CONSTRAINT workouts_request_key UNIQUE (homework_id, request_id),
  CONSTRAINT workouts_review_pair_chk CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
  CONSTRAINT workouts_class_coach_chk CHECK (kind = 'home' OR coach_trainer_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS workouts_trainer_day_idx
  ON public.workouts (trainer_id, performed_on DESC);
CREATE INDEX IF NOT EXISTS workouts_homework_idx
  ON public.workouts (homework_id, performed_on);
CREATE INDEX IF NOT EXISTS workouts_unreviewed_idx
  ON public.workouts (trainer_id, performed_on DESC) WHERE reviewed_at IS NULL;

-- 운동 상세 (실제 기록)
CREATE TABLE IF NOT EXISTS public.workout_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_id       uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  exercise_id      uuid NOT NULL REFERENCES public.exercise_catalog(id) ON DELETE RESTRICT,
  completed        boolean NOT NULL DEFAULT true,
  done_sets        smallint CHECK (done_sets IS NULL OR done_sets BETWEEN 0 AND 99),
  done_reps        smallint CHECK (done_reps IS NULL OR done_reps BETWEEN 0 AND 999),
  done_seconds     integer CHECK (done_seconds IS NULL OR done_seconds BETWEEN 0 AND 7200),
  intensity        text CHECK (intensity IS NULL OR char_length(intensity) <= 20),
  measured_value   numeric,
  pain_body_part_id text REFERENCES public.body_parts(id) ON DELETE RESTRICT,
  pain_side        text CHECK (pain_side IN ('L', 'R', 'B')),
  pain_score       smallint CHECK (pain_score IS NULL OR pain_score BETWEEN 0 AND 10),
  numbness         boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workout_items_key UNIQUE (workout_id, exercise_id),
  CONSTRAINT workout_items_pain_side_chk CHECK (pain_side IS NULL OR pain_body_part_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS workout_items_exercise_idx
  ON public.workout_items (exercise_id);
CREATE INDEX IF NOT EXISTS workout_items_pain_idx
  ON public.workout_items (pain_body_part_id) WHERE pain_score IS NOT NULL;

-- ── 5. 위험 알림 (후속 업무) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.risk_alerts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_item_id uuid NOT NULL REFERENCES public.workout_items(id) ON DELETE CASCADE,
  reason          text NOT NULL CHECK (reason IN ('pain_high', 'pain_jump', 'numbness')),
  raised_at       timestamptz NOT NULL DEFAULT now(),
  ack_trainer_id  uuid REFERENCES auth.users(id),
  acked_at        timestamptz,
  ack_note        text CHECK (ack_note IS NULL OR char_length(ack_note) <= 300),
  CONSTRAINT risk_alerts_item_reason_key UNIQUE (workout_item_id, reason),
  CONSTRAINT risk_alerts_ack_pair_chk CHECK ((ack_trainer_id IS NULL) = (acked_at IS NULL))
);
CREATE INDEX IF NOT EXISTS risk_alerts_open_idx
  ON public.risk_alerts (trainer_id, raised_at DESC) WHERE acked_at IS NULL;

-- ── 6. 기존 테이블 칸 추가 ──────────────────────────────────────────────────
ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS precheck_condition text
    CHECK (precheck_condition IS NULL OR precheck_condition IN ('good', 'ok', 'bad')),
  ADD COLUMN IF NOT EXISTS precheck_pain smallint
    CHECK (precheck_pain IS NULL OR precheck_pain BETWEEN 0 AND 10),
  ADD COLUMN IF NOT EXISTS prechecked_at timestamptz;

ALTER TABLE public.homework
  ADD COLUMN IF NOT EXISTS ends_on date,
  ADD COLUMN IF NOT EXISTS plan_state text NOT NULL DEFAULT 'active'
    CHECK (plan_state IN ('active', 'ended'));

ALTER TABLE public.homework_items
  ADD COLUMN IF NOT EXISTS exercise_id uuid REFERENCES public.exercise_catalog(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS frequency_kind text
    CHECK (frequency_kind IS NULL OR frequency_kind IN ('daily', 'every_other', 'weekly_n')),
  ADD COLUMN IF NOT EXISTS per_week smallint
    CHECK (per_week IS NULL OR per_week BETWEEN 1 AND 7),
  ADD COLUMN IF NOT EXISTS starts_on date,
  ADD COLUMN IF NOT EXISTS stopped_on date;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_items_stopped_chk') THEN
    ALTER TABLE public.homework_items
      ADD CONSTRAINT homework_items_stopped_chk
      CHECK (stopped_on IS NULL OR starts_on IS NULL OR stopped_on >= starts_on);
  END IF;
END $$;

-- 계획서 §2-2: 기존 데이터에 중복이 있으면 UNIQUE 대신 경고만 남긴다.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.homework_items
    WHERE exercise_id IS NOT NULL
    GROUP BY homework_id, exercise_id
    HAVING count(*) > 1
  ) THEN
    RAISE WARNING 'data_v2: homework_items(homework_id, exercise_id) 중복이 있어 UNIQUE 인덱스를 만들지 않았습니다. 중복을 정리한 뒤 다시 적용하세요.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS homework_items_homework_exercise_key
      ON public.homework_items (homework_id, exercise_id)
      WHERE exercise_id IS NOT NULL;
  END IF;
END $$;

ALTER TABLE public.exercise_catalog
  ADD COLUMN IF NOT EXISTS center_id uuid REFERENCES public.centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS measure_unit text
    CHECK (measure_unit IS NULL OR measure_unit IN ('deg', 'cm', 'sec', 'rep', 'kg')),
  ADD COLUMN IF NOT EXISTS better_direction text
    CHECK (better_direction IS NULL OR better_direction IN ('up', 'down')),
  ADD COLUMN IF NOT EXISTS is_assessment boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS exercise_catalog_center_idx
  ON public.exercise_catalog (center_id) WHERE center_id IS NOT NULL;

-- ── 7. RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE public.centers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.body_parts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_body_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_alerts       ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.centers, public.body_parts, public.exercise_body_parts,
  public.member_conditions, public.workouts, public.workout_items, public.risk_alerts
  FROM PUBLIC, anon, authenticated;

-- 센터: 이름·주소만 있는 참조 데이터. 인증된 강사가 읽는다. 쓰기는 관리(SQL)만.
GRANT SELECT ON TABLE public.centers TO authenticated;
DROP POLICY IF EXISTS "Authenticated trainers can view centers" ON public.centers;
CREATE POLICY "Authenticated trainers can view centers" ON public.centers
  FOR SELECT TO authenticated USING (true);

-- 신체 부위: 인증 사용자 읽기 전용.
GRANT SELECT ON TABLE public.body_parts TO authenticated;
DROP POLICY IF EXISTS "Authenticated trainers can view body parts" ON public.body_parts;
CREATE POLICY "Authenticated trainers can view body parts" ON public.body_parts
  FOR SELECT TO authenticated USING (true);

-- 동작_부위: 공개(published) 동작 또는 내 센터 동작만 읽고, 내 센터 동작만 쓴다.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.exercise_body_parts TO authenticated;
DROP POLICY IF EXISTS "Trainers can view visible exercise body parts" ON public.exercise_body_parts;
CREATE POLICY "Trainers can view visible exercise body parts" ON public.exercise_body_parts
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.exercise_catalog ec
    WHERE ec.id = exercise_body_parts.exercise_id
      AND (ec.status = 'published' OR ec.center_id = public.data_v2_current_center())
  ));

DROP POLICY IF EXISTS "Trainers can write own center exercise body parts" ON public.exercise_body_parts;
CREATE POLICY "Trainers can write own center exercise body parts" ON public.exercise_body_parts
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.exercise_catalog ec
    WHERE ec.id = exercise_body_parts.exercise_id
      AND ec.center_id IS NOT NULL
      AND ec.center_id = public.data_v2_current_center()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.exercise_catalog ec
    WHERE ec.id = exercise_body_parts.exercise_id
      AND ec.center_id IS NOT NULL
      AND ec.center_id = public.data_v2_current_center()
  ));

-- 회원 몸 상태(민감정보): 강사 본인 행만 읽는다. 쓰기는 RPC 만.
GRANT SELECT ON TABLE public.member_conditions TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own member conditions" ON public.member_conditions;
CREATE POLICY "Trainers can view own member conditions" ON public.member_conditions
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- 운동·운동 상세·위험 알림: 강사 본인 행만 읽는다. 쓰기는 RPC 만.
GRANT SELECT ON TABLE public.workouts TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own workouts" ON public.workouts;
CREATE POLICY "Trainers can view own workouts" ON public.workouts
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

GRANT SELECT ON TABLE public.workout_items TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own workout items" ON public.workout_items;
CREATE POLICY "Trainers can view own workout items" ON public.workout_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.workouts w
    WHERE w.id = workout_items.workout_id AND w.trainer_id = (SELECT auth.uid())
  ));

GRANT SELECT ON TABLE public.risk_alerts TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own risk alerts" ON public.risk_alerts;
CREATE POLICY "Trainers can view own risk alerts" ON public.risk_alerts
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- 동작 카탈로그: 센터 동작은 내 센터일 때만 쓰기. 공개 동작 읽기 정책은 그대로 둔다.
GRANT INSERT, UPDATE ON TABLE public.exercise_catalog TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own center exercises" ON public.exercise_catalog;
CREATE POLICY "Trainers can view own center exercises" ON public.exercise_catalog
  FOR SELECT TO authenticated
  USING (center_id IS NOT NULL AND center_id = public.data_v2_current_center());

DROP POLICY IF EXISTS "Trainers can insert own center exercises" ON public.exercise_catalog;
CREATE POLICY "Trainers can insert own center exercises" ON public.exercise_catalog
  FOR INSERT TO authenticated
  WITH CHECK (center_id IS NOT NULL AND center_id = public.data_v2_current_center());

DROP POLICY IF EXISTS "Trainers can update own center exercises" ON public.exercise_catalog;
CREATE POLICY "Trainers can update own center exercises" ON public.exercise_catalog
  FOR UPDATE TO authenticated
  USING (center_id IS NOT NULL AND center_id = public.data_v2_current_center())
  WITH CHECK (center_id IS NOT NULL AND center_id = public.data_v2_current_center());
