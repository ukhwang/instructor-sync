-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 3단계 — 기존 데이터 옮기기(백필)
--
-- 근거: docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md §6
-- 멱등: 이미 옮긴 행은 ON CONFLICT DO NOTHING / 이미 값이 있는 칸은 건드리지 않는다.
--        여러 번 실행해도 결과가 같다.
-- 읽기 전환(4단계)·옛 테이블 정리(5단계)는 이 파일의 범위가 아니다. 원본은 그대로 둔다.
--
-- 매핑
--  homework_submissions      → workouts(kind='home', performed_on = 제출일 KST,
--                               request_id = submission id)
--  homework_item_results     → workout_items(completed) — exercise_id 는 homework_items.exercise_id
--  제출 snapshot discomfort  → 같은 운동 줄 동작들의 pain_score (부위 NULL)
--  homework_logs(kind='pain')→ 해당 날짜 운동 줄의 pain_score (부위 NULL)
--  homework_items.exercise_snapshot->>'exercise_id' → homework_items.exercise_id
--  member_progress_*         → 옮기지 않는다(요약 탭에서 기존 패널로 계속 보인다).
--
-- 참고: 계획서는 스냅샷 키를 `->>'id'` 로 적었지만 실제 저장 키는
--       `exercise_id` 다(20260921075052_exercise_catalog_snapshots.sql 의
--       capture_exercise_snapshot). 두 키를 모두 지원한다.
--
-- 운영 Supabase 에는 적용하지 않는다. 로컬 PGlite 검증만 한다.
-- 롤백: 백필 행은 workouts.request_id = homework_submissions.id 로 식별해 지울 수 있다
--       (rollback/20261209010000_data_v2_rpc.down.sql 이 테이블째 되돌린다).
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  v_items integer;
  v_workouts integer;
  v_workout_items integer;
BEGIN
  -- A) 동작 → 카탈로그 매핑 (존재하는 카탈로그 행만, 문자열 비교로 캐스트 오류 방지)
  UPDATE public.homework_items hi
     SET exercise_id = ec.id
    FROM public.exercise_catalog ec
   WHERE hi.exercise_id IS NULL
     AND ec.id::text = COALESCE(
           NULLIF(hi.exercise_snapshot->>'exercise_id', ''),
           NULLIF(hi.exercise_snapshot->>'id', ''));
  GET DIAGNOSTICS v_items = ROW_COUNT;

  -- B) 제출 → 운동 줄(하루 한 줄). 같은 날 이미 줄이 있으면 건너뛴다.
  INSERT INTO public.workouts (trainer_id, homework_id, performed_on, kind, request_id, created_at)
  SELECT h.trainer_id, s.homework_id, (s.submitted_at AT TIME ZONE 'Asia/Seoul')::date,
         'home', s.id, s.submitted_at
    FROM public.homework_submissions s
    JOIN public.homework h ON h.id = s.homework_id
   WHERE NOT EXISTS (
           SELECT 1 FROM public.workouts w
           WHERE w.homework_id = s.homework_id AND w.request_id = s.id)
  ON CONFLICT (homework_id, performed_on, kind) DO NOTHING;
  GET DIAGNOSTICS v_workouts = ROW_COUNT;

  -- C) 동작 결과 → 운동 상세. 카탈로그 매핑이 없는 동작은 건너뛴다(건수는 검증 함수에서 본다).
  INSERT INTO public.workout_items (workout_id, exercise_id, completed, pain_score, created_at)
  SELECT w.id, hi.exercise_id, r.completed, NULL, s.submitted_at
    FROM public.homework_item_results r
    JOIN public.homework_submissions s ON s.id = r.submission_id
    JOIN public.homework_items hi ON hi.id = r.homework_item_id
    JOIN public.workouts w ON w.homework_id = r.homework_id AND w.request_id = s.id
   WHERE hi.exercise_id IS NOT NULL
  ON CONFLICT (workout_id, exercise_id) DO NOTHING;
  GET DIAGNOSTICS v_workout_items = ROW_COUNT;

  -- D) 제출 불편함 → 부위 없는 통증 점수
  UPDATE public.workout_items wi
     SET pain_score = (s.snapshot->>'discomfort_level')::smallint
    FROM public.workouts w
    JOIN public.homework_submissions s ON s.id = w.request_id
   WHERE wi.workout_id = w.id
     AND wi.pain_score IS NULL
     AND s.snapshot->>'discomfort_level' ~ '^([1-9]|10)$';

  -- E) 통증 로그 → 같은 날짜 운동 줄의 통증 점수 (없는 날짜는 만들지 않는다)
  UPDATE public.workout_items wi
     SET pain_score = lvl.level
    FROM (
      SELECT w.id AS workout_id, max((l.payload->>'pain_level')::smallint) AS level
        FROM public.homework_logs l
        JOIN public.workouts w ON w.homework_id = l.homework_id
                              AND w.kind = 'home'
                              AND w.performed_on = (l.created_at AT TIME ZONE 'Asia/Seoul')::date
       WHERE l.kind = 'pain'
         AND l.payload->>'pain_level' ~ '^([1-9]|10)$'
       GROUP BY w.id
    ) lvl
   WHERE wi.workout_id = lvl.workout_id
     AND wi.pain_score IS NULL
     AND lvl.level BETWEEN 1 AND 10;

  RAISE NOTICE 'data_v2 backfill: exercise maps %, home workouts %, workout items %',
    v_items, v_workouts, v_workout_items;
END $$;

-- ── 검증 쿼리(함수): 원본 수와 옮긴 수를 나란히 돌려준다 ─────────────────────
-- ok = true 는 (1) 모든 제출이 운동 줄을 갖고 (2) 매핑 가능한 동작 결과가 모두 옮겨졌고
--        (3) 제출 불편함이 비어 있는 운동 상세가 없음을 뜻한다.
CREATE OR REPLACE FUNCTION public.data_v2_backfill_check()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH counts AS (
    SELECT
      (SELECT count(*) FROM public.homework_submissions) AS submissions,
      (SELECT count(*) FROM public.workouts WHERE kind = 'home') AS home_workouts,
      (SELECT count(*) FROM public.homework_item_results) AS item_results,
      (SELECT count(*) FROM public.workout_items) AS workout_items,
      (SELECT count(*) FROM public.homework_submissions s
        WHERE NOT EXISTS (SELECT 1 FROM public.workouts w
                          WHERE w.homework_id = s.homework_id AND w.request_id = s.id)) AS submissions_missing_workout,
      (SELECT count(*) FROM public.homework_item_results r
        JOIN public.homework_items hi ON hi.id = r.homework_item_id
        WHERE hi.exercise_id IS NULL) AS item_results_unmapped,
      (SELECT count(*) FROM public.homework_item_results r
        JOIN public.homework_items hi ON hi.id = r.homework_item_id
        JOIN public.homework_submissions s ON s.id = r.submission_id
        JOIN public.workouts w ON w.homework_id = r.homework_id AND w.request_id = s.id
        WHERE hi.exercise_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM public.workout_items wi
                          WHERE wi.workout_id = w.id AND wi.exercise_id = hi.exercise_id)) AS item_results_missing_item,
      (SELECT count(*) FROM public.workouts w
        JOIN public.homework_submissions s ON s.id = w.request_id
        WHERE s.snapshot->>'discomfort_level' ~ '^([1-9]|10)$'
          AND NOT EXISTS (SELECT 1 FROM public.workout_items wi
                          WHERE wi.workout_id = w.id AND wi.pain_score IS NOT NULL)) AS discomfort_missing_pain
  )
  SELECT jsonb_build_object(
    'submissions', submissions,
    'home_workouts', home_workouts,
    'item_results', item_results,
    'workout_items', workout_items,
    'submissions_missing_workout', submissions_missing_workout,
    'item_results_unmapped', item_results_unmapped,
    'item_results_missing_item', item_results_missing_item,
    'discomfort_missing_pain', discomfort_missing_pain,
    'ok', (submissions_missing_workout = 0 AND item_results_missing_item = 0
           AND discomfort_missing_pain = 0)
  ) FROM counts
$$;
-- 운영 점검용(전체 건수 노출) — 앱 역할에는 열지 않는다. SQL 편집기에서만 실행한다.
REVOKE ALL ON FUNCTION public.data_v2_backfill_check() FROM PUBLIC, anon, authenticated;
