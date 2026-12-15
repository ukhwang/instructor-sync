-- ─────────────────────────────────────────────────────────────────────────────
-- 20261215000000_data_v7_expand.sql 롤백 (v7 에서 새로 만든 테이블·칸·트리거만)
--
-- 적용 순서: rollback/20261215010000_data_v7_rules.down.sql 을 먼저 적용한 뒤 실행한다.
-- 데이터 폐기 허용 시에만 쓴다. 지우는 것: 신체 측정, 몸 상태 경과, 플랜 대상, 운동 확인 사본,
-- 동작 가져오기·포인트 내역, 그리고 가져와서 만든 복사본 동작.
-- 기존 테이블의 기존 칸·행은 건드리지 않는다 (resolved_on · reviewed_* 는 원래대로 남아 있다).
-- ─────────────────────────────────────────────────────────────────────────────

-- 11. 정책
DROP POLICY IF EXISTS "Authenticated trainers can view published exercises" ON public.exercise_catalog;
CREATE POLICY "Authenticated trainers can view published exercises"
  ON public.exercise_catalog FOR SELECT TO authenticated
  USING (status = 'published');
DROP POLICY IF EXISTS "Trainers can view visible exercise body parts" ON public.exercise_body_parts;
CREATE POLICY "Trainers can view visible exercise body parts" ON public.exercise_body_parts
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.exercise_catalog ec
    WHERE ec.id = exercise_body_parts.exercise_id
      AND (ec.status = 'published' OR ec.center_id = public.data_v2_current_center())
  ));

-- 10 · 9. 포인트 · 가져오기 (복사본 동작도 함께 지운다. 플랜에 쓰였다면 homework_items.exercise_id 는 SET NULL)
DROP VIEW IF EXISTS public.trainer_points;
DROP TABLE IF EXISTS public.trainer_point_ledger;
CREATE TEMP TABLE data_v7_copies ON COMMIT DROP AS
  SELECT copy_exercise_id AS id FROM public.exercise_imports;
DROP TABLE IF EXISTS public.exercise_imports;
DELETE FROM public.exercise_body_parts WHERE exercise_id IN (SELECT id FROM data_v7_copies);
DELETE FROM public.exercise_catalog WHERE id IN (SELECT id FROM data_v7_copies);

-- 8. 동작 공유 칸
DROP TRIGGER IF EXISTS data_v7_guard_exercise_share ON public.exercise_catalog;
DROP FUNCTION IF EXISTS public.data_v7_guard_exercise_share();
DROP INDEX IF EXISTS public.exercise_catalog_shared_idx;
DROP INDEX IF EXISTS public.exercise_catalog_author_idx;
DROP INDEX IF EXISTS public.exercise_catalog_source_idx;
ALTER TABLE public.exercise_catalog
  DROP CONSTRAINT IF EXISTS exercise_catalog_not_own_source_chk,
  DROP CONSTRAINT IF EXISTS exercise_catalog_share_center_chk,
  DROP CONSTRAINT IF EXISTS exercise_catalog_copy_not_shared_chk,
  DROP CONSTRAINT IF EXISTS exercise_catalog_shared_at_chk,
  DROP COLUMN IF EXISTS source_exercise_id,
  DROP COLUMN IF EXISTS shared_at,
  DROP COLUMN IF EXISTS share_state,
  DROP COLUMN IF EXISTS author_trainer_id;

-- 7. 운동 확인 사본 (원본 workouts.reviewed_* 는 그대로)
DROP TRIGGER IF EXISTS data_v7_mirror_workout_review ON public.workouts;
DROP FUNCTION IF EXISTS public.data_v7_mirror_workout_review();
DROP TABLE IF EXISTS public.workout_reviews;

-- 6. 운동 회원 #
DROP INDEX IF EXISTS public.workouts_member_day_idx;
DROP INDEX IF EXISTS public.workouts_plan_member_idx;
DROP INDEX IF EXISTS public.workouts_lesson_member_idx;
ALTER TABLE public.workouts
  DROP CONSTRAINT IF EXISTS workouts_lesson_member_fk,
  DROP CONSTRAINT IF EXISTS workouts_plan_member_fk;
DROP TRIGGER IF EXISTS data_v7_fill_workout_member ON public.workouts;
DROP FUNCTION IF EXISTS public.data_v7_fill_workout_member();
ALTER TABLE public.workouts DROP COLUMN IF EXISTS member_id;

-- 5. 플랜 대상
DROP TABLE IF EXISTS public.plan_target_conditions;

-- 4. 몸 상태 경과
DROP TRIGGER IF EXISTS data_v7_mirror_condition_progress ON public.member_conditions;
DROP FUNCTION IF EXISTS public.data_v7_mirror_condition_progress();
DROP TABLE IF EXISTS public.member_condition_progress;

-- 3. 관리 상태 (resolved_on 은 트리거가 맞춰 두었으므로 그대로 유효)
DROP TRIGGER IF EXISTS data_v7_sync_condition_care ON public.member_conditions;
DROP FUNCTION IF EXISTS public.data_v7_sync_condition_care();
ALTER TABLE public.member_conditions
  DROP CONSTRAINT IF EXISTS member_conditions_care_ended_chk,
  DROP COLUMN IF EXISTS care_ended_on,
  DROP COLUMN IF EXISTS care_state;

-- 2 · 1. 신체 측정 · 회원 칸
DROP TABLE IF EXISTS public.member_body_measurements;
ALTER TABLE public.members DROP COLUMN IF EXISTS birth_date, DROP COLUMN IF EXISTS sex;

-- 0. 부모 UNIQUE · 도우미
ALTER TABLE public.member_conditions DROP CONSTRAINT IF EXISTS member_conditions_id_member_key;
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_id_member_key;
ALTER TABLE public.homework DROP CONSTRAINT IF EXISTS homework_id_member_key;
DROP FUNCTION IF EXISTS public.data_v7_today();
