-- ─────────────────────────────────────────────────────────────────────────────
-- 20261209000000_data_v2_expand.sql 롤백 (신규 테이블·칸만, 기존 데이터·계약 불변)
--
-- 적용 순서 주의: 이 파일은 20261209010000(RPC)·20261209020000(백필) 보다 먼저
-- 되돌리거나, 두 파일의 down 스크립트를 먼저 적용한 뒤 실행한다.
-- 데이터 폐기 허용 시에만 쓴다. 기존 테이블의 기존 칸·행은 건드리지 않는다.
-- ─────────────────────────────────────────────────────────────────────────────

-- 7. RLS 정책·권한 (테이블 DROP 으로 함께 사라지지만 명시해 둔다)
DROP POLICY IF EXISTS "Trainers can update own center exercises" ON public.exercise_catalog;
DROP POLICY IF EXISTS "Trainers can insert own center exercises" ON public.exercise_catalog;
DROP POLICY IF EXISTS "Trainers can view own center exercises" ON public.exercise_catalog;
REVOKE INSERT, UPDATE ON TABLE public.exercise_catalog FROM authenticated;

DROP POLICY IF EXISTS "Trainers can view own risk alerts" ON public.risk_alerts;
DROP POLICY IF EXISTS "Trainers can view own workout items" ON public.workout_items;
DROP POLICY IF EXISTS "Trainers can view own workouts" ON public.workouts;
DROP POLICY IF EXISTS "Trainers can view own member conditions" ON public.member_conditions;
DROP POLICY IF EXISTS "Trainers can write own center exercise body parts" ON public.exercise_body_parts;
DROP POLICY IF EXISTS "Trainers can view visible exercise body parts" ON public.exercise_body_parts;
DROP POLICY IF EXISTS "Authenticated trainers can view body parts" ON public.body_parts;
DROP POLICY IF EXISTS "Authenticated trainers can view centers" ON public.centers;

-- 6. 기존 테이블 칸
DROP INDEX IF EXISTS public.exercise_catalog_center_idx;
ALTER TABLE public.exercise_catalog
  DROP COLUMN IF EXISTS is_assessment,
  DROP COLUMN IF EXISTS better_direction,
  DROP COLUMN IF EXISTS measure_unit,
  DROP COLUMN IF EXISTS center_id;

DROP INDEX IF EXISTS public.homework_items_homework_exercise_key;
ALTER TABLE public.homework_items
  DROP CONSTRAINT IF EXISTS homework_items_stopped_chk,
  DROP COLUMN IF EXISTS stopped_on,
  DROP COLUMN IF EXISTS starts_on,
  DROP COLUMN IF EXISTS per_week,
  DROP COLUMN IF EXISTS frequency_kind,
  DROP COLUMN IF EXISTS exercise_id;

ALTER TABLE public.homework
  DROP COLUMN IF EXISTS plan_state,
  DROP COLUMN IF EXISTS ends_on;

ALTER TABLE public.lessons
  DROP COLUMN IF EXISTS prechecked_at,
  DROP COLUMN IF EXISTS precheck_pain,
  DROP COLUMN IF EXISTS precheck_condition;

DROP FUNCTION IF EXISTS public.data_v2_current_center();

ALTER TABLE public.members  DROP COLUMN IF EXISTS center_id;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS center_id;

-- 5~1. 신규 테이블 (자식 → 부모)
DROP TABLE IF EXISTS public.risk_alerts;
DROP TABLE IF EXISTS public.workout_items;
DROP TABLE IF EXISTS public.workouts;
DROP TABLE IF EXISTS public.member_conditions;
DROP TABLE IF EXISTS public.exercise_body_parts;
DROP TABLE IF EXISTS public.body_parts;
DROP TABLE IF EXISTS public.centers;

-- 0. 복합 FK 용 부모 UNIQUE
ALTER TABLE public.homework DROP CONSTRAINT IF EXISTS homework_id_trainer_key;
