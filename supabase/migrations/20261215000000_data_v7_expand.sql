-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v7 1단계 — ERD v7(19개 논리 테이블)에 맞춘 확장. 덧붙이기만 한다.
--
-- 근거: docs/DATA_V7_ERD_MIGRATION_2026-12-15.md (ERD v7 · 시뮬레이션 v6/v7 결과)
-- 원칙
--  * 기존 테이블의 키·칸은 지우거나 이름을 바꾸지 않는다. 칸·제약·테이블을 추가한다.
--  * 지금 앱이 쓰는 RPC·화면은 그대로 동작해야 한다. 새 칸은 트리거로 채우거나 기본값을 둔다.
--  * 새 테이블은 RLS 를 켜고, 강사는 자기 행만 읽는다. 쓰기는 SECURITY DEFINER RPC(20261215010000)로만.
--  * 회원(토큰·anon)은 새 테이블에 아무 권한이 없다.
--
-- ERD v7 → 물리 테이블
--   센터 centers · 트레이너 profiles · 회원 members(+sex, birth_date)
--   신체 측정 member_body_measurements(신규) · 신체 부위 body_parts · 동작_부위 exercise_body_parts
--   회원 몸 상태 member_conditions(+care_state, care_ended_on) · 몸 상태 경과 member_condition_progress(신규)
--   수업 예약 lessons(+absent·postponed는 20261215010000) · 운동 플랜 homework · 플랜 상세 homework_items
--   플랜_대상 상태 plan_target_conditions(신규) · 운동 workouts(+member_id) · 운동 상세 workout_items
--   운동 확인 workout_reviews(신규, workouts.reviewed_* 를 트리거로 옮겨 적음) · 위험 알림 risk_alerts
--   동작 exercise_catalog(+author·share·source) · 동작 가져오기 exercise_imports(신규)
--   포인트 내역 trainer_point_ledger(신규)
--
-- 롤백: supabase/migrations/rollback/20261215000000_data_v7_expand.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 0. 복합 FK 를 위한 부모 UNIQUE (같은 회원 보장) ──────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homework_id_member_key') THEN
    ALTER TABLE public.homework ADD CONSTRAINT homework_id_member_key UNIQUE (id, member_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lessons_id_member_key') THEN
    ALTER TABLE public.lessons ADD CONSTRAINT lessons_id_member_key UNIQUE (id, member_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_conditions_id_member_key') THEN
    ALTER TABLE public.member_conditions ADD CONSTRAINT member_conditions_id_member_key UNIQUE (id, member_id);
  END IF;
END $$;

-- 오늘(서울) — 트리거·RPC 공용
CREATE OR REPLACE FUNCTION public.data_v7_today()
RETURNS date
LANGUAGE sql
STABLE
SET search_path = ''
AS $$ SELECT (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date $$;
REVOKE ALL ON FUNCTION public.data_v7_today() FROM PUBLIC, anon, authenticated;

-- ── 1. 회원: 성별 · 생년월일 ────────────────────────────────────────────────
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS sex text CHECK (sex IS NULL OR sex IN ('F', 'M')),
  ADD COLUMN IF NOT EXISTS birth_date date CHECK (birth_date IS NULL OR birth_date >= DATE '1900-01-01');

-- ── 2. 신체 측정 (회원의 위크: 회원 # + 순번) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.member_body_measurements (
  member_id   uuid NOT NULL,
  seq         integer NOT NULL CHECK (seq > 0),
  trainer_id  uuid NOT NULL,                     -- 소유: (member_id, trainer_id) → members 로만 묶는다 (중복 관계 제거)
  measured_on date NOT NULL,
  height_cm   numeric(4,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 50 AND 250),
  weight_kg   numeric(4,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 10 AND 300),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, seq),
  CONSTRAINT member_body_measurements_day_key UNIQUE (member_id, measured_on),
  CONSTRAINT member_body_measurements_value_chk CHECK (height_cm IS NOT NULL OR weight_kg IS NOT NULL),
  CONSTRAINT member_body_measurements_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS member_body_measurements_owner_idx
  ON public.member_body_measurements (member_id, trainer_id);

-- ── 3. 회원 몸 상태: '해결' 대신 관리 상태 ─────────────────────────────────
-- resolved_on 은 지금 앱이 쓰므로 남긴다. 트리거가 두 표현을 항상 맞춘다.
ALTER TABLE public.member_conditions
  ADD COLUMN IF NOT EXISTS care_state text NOT NULL DEFAULT 'active'
    CHECK (care_state IN ('active', 'maintenance', 'ended')),
  ADD COLUMN IF NOT EXISTS care_ended_on date;

UPDATE public.member_conditions
   SET care_state = 'ended', care_ended_on = resolved_on
 WHERE resolved_on IS NOT NULL AND care_state <> 'ended';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_conditions_care_ended_chk') THEN
    ALTER TABLE public.member_conditions
      ADD CONSTRAINT member_conditions_care_ended_chk
      CHECK ((care_state = 'ended') = (care_ended_on IS NOT NULL));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.data_v7_sync_condition_care()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.resolved_on IS NOT NULL THEN
    -- 기존 resolve_member_condition 경로: 해결일 = 관리 종료일
    NEW.care_state := 'ended';
    NEW.care_ended_on := COALESCE(NEW.care_ended_on, NEW.resolved_on);
  ELSIF NEW.care_state = 'ended' THEN
    NEW.care_ended_on := COALESCE(NEW.care_ended_on, public.data_v7_today());
    NEW.resolved_on := NEW.care_ended_on;
  ELSE
    NEW.care_ended_on := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_sync_condition_care() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_sync_condition_care ON public.member_conditions;
CREATE TRIGGER data_v7_sync_condition_care
  BEFORE INSERT OR UPDATE ON public.member_conditions
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_sync_condition_care();

-- ── 4. 몸 상태 경과 (몸 상태의 위크: 상태 + 평가일). 덮어쓰지 않고 쌓는다 ──
CREATE TABLE IF NOT EXISTS public.member_condition_progress (
  condition_id uuid NOT NULL,
  assessed_on  date NOT NULL,
  member_id    uuid NOT NULL,
  trainer_id   uuid NOT NULL,                    -- 소유: (member_id, trainer_id) → members
  severity     text NOT NULL CHECK (severity IN ('mild', 'moderate', 'severe')),
  pain_score   smallint CHECK (pain_score IS NULL OR pain_score BETWEEN 0 AND 10),
  rom_value    numeric CHECK (rom_value IS NULL OR rom_value >= 0),
  note         text CHECK (note IS NULL OR char_length(note) <= 500),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (condition_id, assessed_on),
  CONSTRAINT member_condition_progress_condition_fk FOREIGN KEY (condition_id, member_id)
    REFERENCES public.member_conditions (id, member_id) ON DELETE CASCADE,
  CONSTRAINT member_condition_progress_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS member_condition_progress_condition_idx
  ON public.member_condition_progress (condition_id, member_id);
CREATE INDEX IF NOT EXISTS member_condition_progress_owner_idx
  ON public.member_condition_progress (member_id, trainer_id, assessed_on DESC);

-- 지금까지의 몸 상태를 첫 경과로 옮긴다 (멱등)
INSERT INTO public.member_condition_progress (condition_id, assessed_on, member_id, trainer_id, severity)
SELECT mc.id, COALESCE(mc.started_on, (mc.created_at AT TIME ZONE 'Asia/Seoul')::date),
       mc.member_id, mc.trainer_id, mc.severity
FROM public.member_conditions mc
ON CONFLICT (condition_id, assessed_on) DO NOTHING;

-- 기존 upsert_member_condition 이 심한 정도를 덮어써도 그날 경과로 남긴다.
-- assess_member_condition(신규 RPC)은 스스로 경과를 쓰므로 data_v7.skip_progress_mirror 로 건너뛴다.
CREATE OR REPLACE FUNCTION public.data_v7_mirror_condition_progress()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('data_v7.skip_progress_mirror', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.severity IS NOT DISTINCT FROM OLD.severity THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.member_condition_progress (condition_id, assessed_on, member_id, trainer_id, severity)
  VALUES (NEW.id, public.data_v7_today(), NEW.member_id, NEW.trainer_id, NEW.severity)
  ON CONFLICT (condition_id, assessed_on) DO UPDATE
    SET severity = EXCLUDED.severity, updated_at = clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_mirror_condition_progress() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_mirror_condition_progress ON public.member_conditions;
CREATE TRIGGER data_v7_mirror_condition_progress
  AFTER INSERT OR UPDATE OF severity ON public.member_conditions
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_mirror_condition_progress();

-- ── 5. 플랜_대상 상태 (플랜 × 몸 상태: 이 플랜을 왜 짰나) ────────────────────
CREATE TABLE IF NOT EXISTS public.plan_target_conditions (
  homework_id  uuid NOT NULL,
  condition_id uuid NOT NULL,
  member_id    uuid NOT NULL,
  trainer_id   uuid NOT NULL,                    -- 소유: (homework_id, trainer_id) → homework
  goal         text CHECK (goal IS NULL OR char_length(goal) <= 200),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (homework_id, condition_id),
  CONSTRAINT plan_target_conditions_plan_fk FOREIGN KEY (homework_id, member_id)
    REFERENCES public.homework (id, member_id) ON DELETE CASCADE,
  CONSTRAINT plan_target_conditions_plan_owner_fk FOREIGN KEY (homework_id, trainer_id)
    REFERENCES public.homework (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT plan_target_conditions_condition_fk FOREIGN KEY (condition_id, member_id)
    REFERENCES public.member_conditions (id, member_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS plan_target_conditions_condition_idx
  ON public.plan_target_conditions (condition_id, member_id);
CREATE INDEX IF NOT EXISTS plan_target_conditions_plan_member_idx
  ON public.plan_target_conditions (homework_id, member_id);
CREATE INDEX IF NOT EXISTS plan_target_conditions_plan_owner_idx
  ON public.plan_target_conditions (homework_id, trainer_id);

-- ── 6. 운동: 회원 # (플랜·예약과 같은 회원) ────────────────────────────────
ALTER TABLE public.workouts ADD COLUMN IF NOT EXISTS member_id uuid;

UPDATE public.workouts w
   SET member_id = h.member_id
  FROM public.homework h
 WHERE h.id = w.homework_id AND w.member_id IS NULL;

-- 지금 RPC 들은 member_id 를 넘기지 않는다 → 플랜에서 채운다.
CREATE OR REPLACE FUNCTION public.data_v7_fill_workout_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.member_id IS NULL THEN
    SELECT h.member_id INTO NEW.member_id FROM public.homework h WHERE h.id = NEW.homework_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_fill_workout_member() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_fill_workout_member ON public.workouts;
CREATE TRIGGER data_v7_fill_workout_member
  BEFORE INSERT OR UPDATE OF homework_id, member_id ON public.workouts
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_fill_workout_member();

ALTER TABLE public.workouts ALTER COLUMN member_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_plan_member_fk') THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_plan_member_fk FOREIGN KEY (homework_id, member_id)
      REFERENCES public.homework (id, member_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_lesson_member_fk') THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_lesson_member_fk FOREIGN KEY (lesson_id, member_id)
      REFERENCES public.lessons (id, member_id) ON DELETE SET NULL (lesson_id);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS workouts_member_day_idx ON public.workouts (member_id, performed_on DESC);
CREATE INDEX IF NOT EXISTS workouts_plan_member_idx ON public.workouts (homework_id, member_id);
CREATE INDEX IF NOT EXISTS workouts_lesson_member_idx ON public.workouts (lesson_id, member_id) WHERE lesson_id IS NOT NULL;

-- ── 7. 운동 확인 (후속 업무, 운동과 1 : 0..1) ──────────────────────────────
-- 지금 앱은 workouts.reviewed_* 에 쓴다. 트리거가 이 테이블에 그대로 옮겨 적는다.
-- 앱 전환(다음 단계) 뒤에 workouts.reviewed_* 를 정리한다.
CREATE TABLE IF NOT EXISTS public.workout_reviews (
  workout_id  uuid PRIMARY KEY REFERENCES public.workouts(id) ON DELETE CASCADE,
  trainer_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id),
  comment     text CHECK (comment IS NULL OR char_length(comment) <= 300),
  reviewed_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS workout_reviews_trainer_idx ON public.workout_reviews (trainer_id, reviewed_at DESC);
CREATE INDEX IF NOT EXISTS workout_reviews_reviewer_idx ON public.workout_reviews (reviewer_id);

INSERT INTO public.workout_reviews (workout_id, trainer_id, reviewer_id, comment, reviewed_at)
SELECT w.id, w.trainer_id, w.reviewed_by, w.trainer_comment, w.reviewed_at
FROM public.workouts w
WHERE w.reviewed_at IS NOT NULL
ON CONFLICT (workout_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.data_v7_mirror_workout_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.reviewed_at IS NULL THEN
    DELETE FROM public.workout_reviews WHERE workout_id = NEW.id;
  ELSE
    INSERT INTO public.workout_reviews (workout_id, trainer_id, reviewer_id, comment, reviewed_at)
    VALUES (NEW.id, NEW.trainer_id, NEW.reviewed_by, NEW.trainer_comment, NEW.reviewed_at)
    ON CONFLICT (workout_id) DO UPDATE
      SET reviewer_id = EXCLUDED.reviewer_id,
          comment = EXCLUDED.comment,
          reviewed_at = EXCLUDED.reviewed_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_mirror_workout_review() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_mirror_workout_review ON public.workouts;
CREATE TRIGGER data_v7_mirror_workout_review
  AFTER INSERT OR UPDATE OF reviewed_by, reviewed_at, trainer_comment ON public.workouts
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_mirror_workout_review();

-- ── 8. 동작: 작성자 · 공유 · 원본(자기 참조) ───────────────────────────────
ALTER TABLE public.exercise_catalog
  ADD COLUMN IF NOT EXISTS author_trainer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS share_state text NOT NULL DEFAULT 'private'
    CHECK (share_state IN ('private', 'shared')),
  ADD COLUMN IF NOT EXISTS shared_at timestamptz,
  ADD COLUMN IF NOT EXISTS source_exercise_id uuid REFERENCES public.exercise_catalog(id) ON DELETE RESTRICT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'exercise_catalog_shared_at_chk') THEN
    ALTER TABLE public.exercise_catalog
      ADD CONSTRAINT exercise_catalog_shared_at_chk CHECK ((share_state = 'shared') = (shared_at IS NOT NULL)),
      ADD CONSTRAINT exercise_catalog_copy_not_shared_chk
        CHECK (NOT (source_exercise_id IS NOT NULL AND share_state = 'shared')),
      ADD CONSTRAINT exercise_catalog_share_center_chk
        CHECK (share_state = 'private' OR center_id IS NOT NULL),
      ADD CONSTRAINT exercise_catalog_not_own_source_chk
        CHECK (source_exercise_id IS NULL OR source_exercise_id <> id);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS exercise_catalog_shared_idx
  ON public.exercise_catalog (shared_at DESC) WHERE share_state = 'shared';
CREATE INDEX IF NOT EXISTS exercise_catalog_author_idx
  ON public.exercise_catalog (author_trainer_id) WHERE author_trainer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS exercise_catalog_source_idx
  ON public.exercise_catalog (source_exercise_id) WHERE source_exercise_id IS NOT NULL;

-- 센터 동작은 등록한 강사를 작성자로 남긴다. 공유·원본 칸은 공유 RPC 만 바꾼다.
CREATE OR REPLACE FUNCTION public.data_v7_guard_exercise_share()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_by_rpc boolean := current_setting('data_v7.share_rpc', true) = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.center_id IS NOT NULL AND NEW.author_trainer_id IS NULL THEN
      NEW.author_trainer_id := (SELECT auth.uid());
    END IF;
    IF NOT v_by_rpc AND (NEW.share_state <> 'private' OR NEW.source_exercise_id IS NOT NULL) THEN
      RAISE EXCEPTION 'exercise_share_rpc_only' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NOT v_by_rpc AND (
      NEW.share_state IS DISTINCT FROM OLD.share_state
      OR NEW.shared_at IS DISTINCT FROM OLD.shared_at
      OR NEW.source_exercise_id IS DISTINCT FROM OLD.source_exercise_id
      OR NEW.author_trainer_id IS DISTINCT FROM OLD.author_trainer_id) THEN
    RAISE EXCEPTION 'exercise_share_rpc_only' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_guard_exercise_share() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_guard_exercise_share ON public.exercise_catalog;
CREATE TRIGGER data_v7_guard_exercise_share
  BEFORE INSERT OR UPDATE ON public.exercise_catalog
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_guard_exercise_share();

-- ── 9. 동작 가져오기 (공유의 How) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.exercise_imports (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_exercise_id  uuid NOT NULL REFERENCES public.exercise_catalog(id) ON DELETE RESTRICT,
  importer_trainer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  copy_exercise_id    uuid NOT NULL REFERENCES public.exercise_catalog(id) ON DELETE RESTRICT,
  imported_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exercise_imports_copy_key UNIQUE (copy_exercise_id),
  CONSTRAINT exercise_imports_once_key UNIQUE (source_exercise_id, importer_trainer_id)
);
CREATE INDEX IF NOT EXISTS exercise_imports_importer_idx ON public.exercise_imports (importer_trainer_id, imported_at DESC);

-- ── 10. 포인트 내역 (트레이너의 위크). 잔액은 저장하지 않는다 ───────────────
CREATE TABLE IF NOT EXISTS public.trainer_point_ledger (
  trainer_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seq         integer NOT NULL CHECK (seq > 0),
  occurred_on date NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('import_received', 'used_in_plan')),
  points      integer NOT NULL CHECK (points > 0),
  import_id   uuid NOT NULL REFERENCES public.exercise_imports(id) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trainer_id, seq),
  CONSTRAINT trainer_point_ledger_once_key UNIQUE (import_id, reason)
);

CREATE OR REPLACE VIEW public.trainer_points
WITH (security_invoker = true) AS
SELECT l.trainer_id, sum(l.points)::integer AS points
FROM public.trainer_point_ledger l
GROUP BY l.trainer_id;

-- RLS 정책이 거르는 칸(trainer_id) 인덱스 — 정책 조건이 행마다 전체 스캔이 되지 않게
CREATE INDEX IF NOT EXISTS member_body_measurements_trainer_idx ON public.member_body_measurements (trainer_id);
CREATE INDEX IF NOT EXISTS member_condition_progress_trainer_idx ON public.member_condition_progress (trainer_id);
CREATE INDEX IF NOT EXISTS plan_target_conditions_trainer_idx ON public.plan_target_conditions (trainer_id);

-- ── 11. RLS ─────────────────────────────────────────────────────────────────
ALTER TABLE public.member_body_measurements  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_condition_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_target_conditions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_reviews           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_imports          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_point_ledger      ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.member_body_measurements, public.member_condition_progress,
  public.plan_target_conditions, public.workout_reviews, public.exercise_imports,
  public.trainer_point_ledger, public.trainer_points
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.member_body_measurements, public.member_condition_progress,
  public.plan_target_conditions, public.workout_reviews, public.exercise_imports,
  public.trainer_point_ledger, public.trainer_points
  TO authenticated;

DROP POLICY IF EXISTS "Trainers can view own body measurements" ON public.member_body_measurements;
CREATE POLICY "Trainers can view own body measurements" ON public.member_body_measurements
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Trainers can view own condition progress" ON public.member_condition_progress;
CREATE POLICY "Trainers can view own condition progress" ON public.member_condition_progress
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Trainers can view own plan targets" ON public.plan_target_conditions;
CREATE POLICY "Trainers can view own plan targets" ON public.plan_target_conditions
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Trainers can view own workout reviews" ON public.workout_reviews;
CREATE POLICY "Trainers can view own workout reviews" ON public.workout_reviews
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- 가져오기: 가져간 사람, 그리고 원본 작성자가 볼 수 있다.
DROP POLICY IF EXISTS "Trainers can view own exercise imports" ON public.exercise_imports;
CREATE POLICY "Trainers can view own exercise imports" ON public.exercise_imports
  FOR SELECT TO authenticated
  USING (importer_trainer_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.exercise_catalog ec
               WHERE ec.id = exercise_imports.source_exercise_id
                 AND ec.author_trainer_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trainers can view own points" ON public.trainer_point_ledger;
CREATE POLICY "Trainers can view own points" ON public.trainer_point_ledger
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- 공유 중인 동작은 다른 센터 강사도 둘러볼 수 있다 (쓰기는 여전히 내 센터만).
-- 새 정책을 늘리지 않고 기존 공개 동작 정책에 합친다 (같은 역할·동작의 permissive 정책 수 유지).
DROP POLICY IF EXISTS "Authenticated trainers can view published exercises" ON public.exercise_catalog;
CREATE POLICY "Authenticated trainers can view published exercises" ON public.exercise_catalog
  FOR SELECT TO authenticated USING (status = 'published' OR share_state = 'shared');

DROP POLICY IF EXISTS "Trainers can view visible exercise body parts" ON public.exercise_body_parts;
CREATE POLICY "Trainers can view visible exercise body parts" ON public.exercise_body_parts
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.exercise_catalog ec
    WHERE ec.id = exercise_body_parts.exercise_id
      AND (ec.status = 'published' OR ec.share_state = 'shared'
           OR ec.center_id = (SELECT public.data_v2_current_center()))
  ));
