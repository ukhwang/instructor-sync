-- 20261215010000_data_v7_rules 되돌리기.
-- 되돌리기 전에 v7 규칙에서만 가능한 데이터가 있으면 멈춘다 (조용히 지우지 않는다):
--   같은 날 수업 2줄, 결석·연기 예약, 이름이 같은 센터 복사본.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.workouts GROUP BY homework_id, performed_on, kind HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'data_v7 rollback: 같은 플랜·같은 날·같은 구분 운동이 2줄 이상 있습니다. 먼저 정리하세요.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lessons WHERE status IN ('absent', 'postponed')) THEN
    RAISE EXCEPTION 'data_v7 rollback: 결석·연기 예약이 있습니다. 먼저 상태를 옮기세요.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.exercise_catalog GROUP BY name, content_version HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'data_v7 rollback: 이름·버전이 같은 동작이 여러 개 있습니다 (가져온 복사본). 먼저 정리하세요.';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.add_member_body_measurement(uuid, date, numeric, numeric);
DROP FUNCTION IF EXISTS public.assess_member_condition(uuid, text, date, smallint, numeric, text);
DROP FUNCTION IF EXISTS public.set_member_condition_care(uuid, text, date);
DROP FUNCTION IF EXISTS public.set_plan_targets(uuid, jsonb);
DROP FUNCTION IF EXISTS public.share_exercise(uuid);
DROP FUNCTION IF EXISTS public.unshare_exercise(uuid);
DROP FUNCTION IF EXISTS public.import_exercise(uuid);
DROP FUNCTION IF EXISTS public.data_v7_auto_no_show(date);
DROP TRIGGER IF EXISTS data_v7_points_on_plan_use ON public.homework_items;
DROP TRIGGER IF EXISTS data_v7_guard_plan_exercise ON public.homework_items;
DROP FUNCTION IF EXISTS public.data_v7_points_on_plan_use();
DROP FUNCTION IF EXISTS public.data_v7_guard_plan_exercise();
DROP FUNCTION IF EXISTS public.data_v7_award_points(uuid, text, integer, uuid);

DROP INDEX IF EXISTS public.exercise_catalog_center_name_key;
DROP INDEX IF EXISTS public.exercise_catalog_library_name_key;
ALTER TABLE public.exercise_catalog
  ADD CONSTRAINT exercise_catalog_name_content_version_key UNIQUE (name, content_version);

DROP INDEX IF EXISTS public.workouts_class_lesson_key;
DROP INDEX IF EXISTS public.workouts_home_day_key;
ALTER TABLE public.workouts ADD CONSTRAINT workouts_day_key UNIQUE (homework_id, performed_on, kind);

ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_no_overlap;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_no_overlap EXCLUDE USING gist (
  trainer_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status <> 'cancelled');
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_status_chk;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_status_chk
  CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled'));

-- 원래 함수 본문 (20261114000000 · 20261209010000 · 20260921075052 그대로)

CREATE OR REPLACE FUNCTION public.set_lesson_status(p_lesson_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer_id uuid := (SELECT auth.uid());
  v_lesson public.lessons%ROWTYPE;
BEGIN
  IF v_trainer_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('scheduled', 'no_show', 'cancelled') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_input');
  END IF;

  SELECT * INTO v_lesson FROM public.lessons
  WHERE id = p_lesson_id AND trainer_id = v_trainer_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'lesson_not_found');
  END IF;
  IF v_lesson.status = p_status THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'lesson', to_jsonb(v_lesson));
  END IF;
  -- 완료된 수업은 revert_lesson_completion 으로만 되돌린다 (패키지 복원 보장).
  IF v_lesson.status = 'completed' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_status');
  END IF;

  BEGIN
    UPDATE public.lessons
       SET status = p_status, updated_at = now()
     WHERE id = p_lesson_id
    RETURNING * INTO v_lesson;
  EXCEPTION WHEN exclusion_violation THEN
    -- 취소된 수업을 되살릴 때 그 사이 다른 수업이 들어온 경우
    RETURN jsonb_build_object('success', false, 'reason', 'time_conflict');
  END;

  RETURN jsonb_build_object('success', true, 'replayed', false, 'lesson', to_jsonb(v_lesson));
END;
$$;

CREATE OR REPLACE FUNCTION public.data_v2_raise_risk_alerts(p_workout_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item public.workout_items%ROWTYPE;
  v_workout public.workouts%ROWTYPE;
  v_member_id uuid;
  v_prev smallint;
BEGIN
  SELECT * INTO v_item FROM public.workout_items WHERE id = p_workout_item_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO v_workout FROM public.workouts WHERE id = v_item.workout_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT h.member_id INTO v_member_id FROM public.homework h WHERE h.id = v_workout.homework_id;

  IF v_item.pain_score IS NOT NULL AND v_item.pain_score >= 7 THEN
    INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
    VALUES (v_workout.trainer_id, v_item.id, 'pain_high')
    ON CONFLICT (workout_item_id, reason) DO NOTHING;
  END IF;

  IF v_item.numbness THEN
    INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
    VALUES (v_workout.trainer_id, v_item.id, 'numbness')
    ON CONFLICT (workout_item_id, reason) DO NOTHING;
  END IF;

  IF v_item.pain_score IS NOT NULL THEN
    SELECT wi.pain_score INTO v_prev
    FROM public.workout_items wi
    JOIN public.workouts w ON w.id = wi.workout_id
    JOIN public.homework h ON h.id = w.homework_id
    WHERE h.member_id = v_member_id
      AND h.trainer_id = v_workout.trainer_id
      AND wi.pain_score IS NOT NULL
      AND wi.id <> v_item.id
      AND (
        (v_item.pain_body_part_id IS NOT NULL AND wi.pain_body_part_id = v_item.pain_body_part_id)
        OR (v_item.pain_body_part_id IS NULL AND wi.exercise_id = v_item.exercise_id)
      )
      AND (w.performed_on, wi.created_at, wi.id) < (v_workout.performed_on, v_item.created_at, v_item.id)
    ORDER BY w.performed_on DESC, wi.created_at DESC, wi.id DESC
    LIMIT 1;

    IF v_prev IS NOT NULL AND (v_item.pain_score - v_prev) >= 3 THEN
      INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
      VALUES (v_workout.trainer_id, v_item.id, 'pain_jump')
      ON CONFLICT (workout_item_id, reason) DO NOTHING;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_workout(
  p_token text,
  p_performed_on date,
  p_items jsonb,
  p_feel text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_workout public.workouts%ROWTYPE;
  v_existing public.workout_requests%ROWTYPE;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_day date;
  v_feel text := NULLIF(btrim(COALESCE(p_feel, '')), '');
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_items jsonb;
  v_payload jsonb;
  v_response jsonb;
  v_alerts jsonb;
  rec record;
BEGIN
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked');
  END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'expired');
  END IF;

  v_day := COALESCE(p_performed_on, v_today);
  IF v_day > v_today OR v_day < (v_hw.created_at AT TIME ZONE 'Asia/Seoul')::date THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_performed_on');
  END IF;
  IF v_feel IS NOT NULL AND v_feel NOT IN ('good', 'uneasy', 'hurt') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_feel');
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 20 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE jsonb_typeof(it) IS DISTINCT FROM 'object'
      OR COALESCE(it->>'exercise_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (it ? 'completed' AND jsonb_typeof(it->'completed') <> 'boolean')
      OR (NULLIF(it->>'done_sets', '') IS NOT NULL AND it->>'done_sets' !~ '^[0-9]{1,2}$')
      OR (NULLIF(it->>'done_reps', '') IS NOT NULL AND it->>'done_reps' !~ '^[0-9]{1,3}$')
      OR (NULLIF(it->>'done_seconds', '') IS NOT NULL AND CASE
            WHEN it->>'done_seconds' ~ '^[0-9]{1,4}$'
            THEN (it->>'done_seconds')::integer > 7200 ELSE true END)
      OR (NULLIF(btrim(COALESCE(it->>'intensity', '')), '') IS NOT NULL
          AND char_length(btrim(it->>'intensity')) > 20)
      OR (NULLIF(it->>'measured_value', '') IS NOT NULL
          AND it->>'measured_value' !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$')
      OR (NULLIF(it->>'pain_score', '') IS NOT NULL AND it->>'pain_score' !~ '^([0-9]|10)$')
      OR (NULLIF(it->>'pain_side', '') IS NOT NULL AND it->>'pain_side' NOT IN ('L', 'R', 'B'))
      OR (it ? 'numbness' AND jsonb_typeof(it->'numbness') <> 'boolean')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF (SELECT count(DISTINCT it->>'exercise_id') FROM jsonb_array_elements(p_items) AS it)
     <> jsonb_array_length(p_items) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NULLIF(it->>'pain_body_part_id', '') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.body_parts bp WHERE bp.id = it->>'pain_body_part_id')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_body_part');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NULLIF(it->>'pain_score', '') IS NOT NULL
      AND NULLIF(it->>'pain_body_part_id', '') IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'pain_body_part_required');
  END IF;

  -- 같은 플랜에 있고, 아직 중단되지 않은 동작만 허용한다.
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NOT EXISTS (
      SELECT 1 FROM public.homework_items hi
      WHERE hi.homework_id = v_hw.id
        AND hi.exercise_id = (it->>'exercise_id')::uuid
        AND (hi.stopped_on IS NULL OR hi.stopped_on > v_day)
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_not_in_plan');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'exercise_id', (it->>'exercise_id')::uuid,
           'completed', COALESCE((it->>'completed')::boolean, true),
           'done_sets', NULLIF(it->>'done_sets', '')::smallint,
           'done_reps', NULLIF(it->>'done_reps', '')::smallint,
           'done_seconds', NULLIF(it->>'done_seconds', '')::integer,
           'intensity', NULLIF(btrim(COALESCE(it->>'intensity', '')), ''),
           'measured_value', NULLIF(it->>'measured_value', '')::numeric,
           'pain_body_part_id', NULLIF(it->>'pain_body_part_id', ''),
           'pain_side', NULLIF(it->>'pain_side', ''),
           'pain_score', NULLIF(it->>'pain_score', '')::smallint,
           'numbness', COALESCE((it->>'numbness')::boolean, false)
         ) ORDER BY (it->>'exercise_id')::uuid), '[]'::jsonb)
  INTO v_items
  FROM jsonb_array_elements(p_items) AS it;

  v_payload := jsonb_build_object('performed_on', v_day, 'feel', v_feel, 'note', v_note, 'items', v_items);

  SELECT * INTO v_existing FROM public.workout_requests
  WHERE homework_id = v_hw.id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
    END IF;
    RETURN v_existing.response;
  END IF;

  INSERT INTO public.workouts (trainer_id, homework_id, performed_on, kind, feel, member_note, request_id)
  VALUES (v_hw.trainer_id, v_hw.id, v_day, 'home', v_feel, v_note, p_request_id)
  ON CONFLICT (homework_id, performed_on, kind) DO UPDATE
    SET feel = EXCLUDED.feel,
        member_note = EXCLUDED.member_note,
        request_id = EXCLUDED.request_id
  RETURNING * INTO v_workout;

  -- 그날 기록에서 빠진 동작의 상세는 지운다(그 항목의 위험 알림도 함께 사라진다).
  DELETE FROM public.workout_items wi
  WHERE wi.workout_id = v_workout.id
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_items) AS it
      WHERE (it->>'exercise_id')::uuid = wi.exercise_id
    );

  INSERT INTO public.workout_items (
    workout_id, exercise_id, completed, done_sets, done_reps, done_seconds,
    intensity, measured_value, pain_body_part_id, pain_side, pain_score, numbness)
  SELECT v_workout.id, (it->>'exercise_id')::uuid,
         COALESCE((it->>'completed')::boolean, true),
         NULLIF(it->>'done_sets', '')::smallint,
         NULLIF(it->>'done_reps', '')::smallint,
         NULLIF(it->>'done_seconds', '')::integer,
         NULLIF(btrim(COALESCE(it->>'intensity', '')), ''),
         NULLIF(it->>'measured_value', '')::numeric,
         NULLIF(it->>'pain_body_part_id', ''),
         NULLIF(it->>'pain_side', ''),
         NULLIF(it->>'pain_score', '')::smallint,
         COALESCE((it->>'numbness')::boolean, false)
  FROM jsonb_array_elements(v_items) AS it
  ON CONFLICT (workout_id, exercise_id) DO UPDATE
    SET completed = EXCLUDED.completed,
        done_sets = EXCLUDED.done_sets,
        done_reps = EXCLUDED.done_reps,
        done_seconds = EXCLUDED.done_seconds,
        intensity = EXCLUDED.intensity,
        measured_value = EXCLUDED.measured_value,
        pain_body_part_id = EXCLUDED.pain_body_part_id,
        pain_side = EXCLUDED.pain_side,
        pain_score = EXCLUDED.pain_score,
        numbness = EXCLUDED.numbness;

  FOR rec IN SELECT id FROM public.workout_items WHERE workout_id = v_workout.id LOOP
    PERFORM public.data_v2_raise_risk_alerts(rec.id);
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', ra.id, 'reason', ra.reason,
           'workoutItemId', ra.workout_item_id) ORDER BY ra.raised_at, ra.reason), '[]'::jsonb)
  INTO v_alerts
  FROM public.risk_alerts ra
  WHERE ra.workout_item_id IN (SELECT id FROM public.workout_items WHERE workout_id = v_workout.id);

  v_response := jsonb_build_object('success', true,
    'workout', jsonb_build_object('id', v_workout.id, 'performedOn', v_workout.performed_on,
      'kind', v_workout.kind, 'feel', v_workout.feel, 'requestId', v_workout.request_id),
    'items', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.exercise_id), '[]'::jsonb)
              FROM (SELECT exercise_id, completed, done_sets, done_reps, done_seconds, intensity,
                           measured_value, pain_body_part_id, pain_side, pain_score, numbness
                    FROM public.workout_items WHERE workout_id = v_workout.id) x),
    'alerts', v_alerts);

  INSERT INTO public.workout_requests (homework_id, request_id, request_payload, response)
  VALUES (v_hw.id, p_request_id, v_payload, v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.data_v2_mirror_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
BEGIN
  SELECT * INTO v_hw FROM public.homework WHERE id = NEW.homework_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  -- 동작 → 카탈로그 매핑이 하나도 없으면 빈 운동 줄을 만들지 않는다.
  IF NOT EXISTS (
    SELECT 1 FROM public.homework_items hi
    WHERE hi.homework_id = NEW.homework_id AND hi.exercise_id IS NOT NULL
  ) THEN
    RETURN NEW;
  END IF;

  BEGIN
    INSERT INTO public.workouts (trainer_id, homework_id, performed_on, kind, request_id, created_at)
    VALUES (v_hw.trainer_id, NEW.homework_id,
            (NEW.submitted_at AT TIME ZONE 'Asia/Seoul')::date, 'home', NEW.id, NEW.submitted_at)
    ON CONFLICT (homework_id, performed_on, kind) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_lesson_with_plan(
  p_lesson_id uuid,
  p_class_items jsonb DEFAULT '[]'::jsonb,
  p_plan jsonb DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_lesson public.lessons%ROWTYPE;
  v_existing public.lesson_completion_requests%ROWTYPE;
  v_payload jsonb;
  v_plan jsonb := CASE WHEN p_plan IS NULL OR p_plan = 'null'::jsonb THEN NULL ELSE p_plan END;
  v_class_items jsonb;
  v_member_name text;
  v_plan_id uuid;
  v_plan_token text;
  v_plan_expires timestamptz;
  v_plan_why text;
  v_plan_message text;
  v_plan_request uuid;
  v_plan_start date;
  v_homework_id uuid;
  v_lesson_result jsonb;
  v_workout public.workouts%ROWTYPE;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_response jsonb;
  rec record;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT * INTO v_lesson FROM public.lessons
  WHERE id = p_lesson_id AND trainer_id = v_trainer
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'lesson_not_found');
  END IF;
  IF v_lesson.status IN ('cancelled', 'no_show') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_status');
  END IF;

  -- 수업 동작 검증
  IF jsonb_typeof(COALESCE(p_class_items, '[]'::jsonb)) IS DISTINCT FROM 'array'
     OR jsonb_array_length(COALESCE(p_class_items, '[]'::jsonb)) > 20 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_class_items');
  END IF;
  v_class_items := COALESCE(p_class_items, '[]'::jsonb);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_class_items) AS it
    WHERE jsonb_typeof(it) IS DISTINCT FROM 'object'
      OR COALESCE(it->>'exercise_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (it ? 'completed' AND jsonb_typeof(it->'completed') <> 'boolean')
      OR (NULLIF(it->>'done_sets', '') IS NOT NULL AND it->>'done_sets' !~ '^[0-9]{1,2}$')
      OR (NULLIF(it->>'done_reps', '') IS NOT NULL AND it->>'done_reps' !~ '^[0-9]{1,3}$')
      OR (NULLIF(it->>'done_seconds', '') IS NOT NULL AND CASE
            WHEN it->>'done_seconds' ~ '^[0-9]{1,4}$'
            THEN (it->>'done_seconds')::integer > 7200 ELSE true END)
      OR (NULLIF(btrim(COALESCE(it->>'intensity', '')), '') IS NOT NULL
          AND char_length(btrim(it->>'intensity')) > 20)
      OR (NULLIF(it->>'measured_value', '') IS NOT NULL
          AND it->>'measured_value' !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$')
      OR (NULLIF(it->>'pain_score', '') IS NOT NULL AND it->>'pain_score' !~ '^([0-9]|10)$')
      OR (NULLIF(it->>'pain_side', '') IS NOT NULL AND it->>'pain_side' NOT IN ('L', 'R', 'B'))
      OR (it ? 'numbness' AND jsonb_typeof(it->'numbness') <> 'boolean')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_class_items');
  END IF;
  IF (SELECT count(DISTINCT it->>'exercise_id') FROM jsonb_array_elements(v_class_items) AS it)
     <> jsonb_array_length(v_class_items) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_class_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_class_items) AS it
    WHERE NOT EXISTS (SELECT 1 FROM public.exercise_catalog ec WHERE ec.id::text = it->>'exercise_id')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_class_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_class_items) AS it
    WHERE NULLIF(it->>'pain_score', '') IS NOT NULL
      AND NULLIF(it->>'pain_body_part_id', '') IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'pain_body_part_required');
  END IF;

  -- 플랜(숙제) 검증: create_homework_v2 가 받는 항목 모양 + 주기 칸
  IF v_plan IS NOT NULL THEN
    IF jsonb_typeof(v_plan) IS DISTINCT FROM 'object'
       OR NULLIF(btrim(COALESCE(v_plan->>'why', '')), '') IS NULL
       OR NULLIF(v_plan->>'token', '') IS NULL
       OR NULLIF(v_plan->>'token_expires_at', '') IS NULL
       OR jsonb_typeof(v_plan->'items') IS DISTINCT FROM 'array' THEN
      RETURN jsonb_build_object('success', false, 'reason', 'invalid_plan');
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_plan->'items') AS it
      WHERE (NULLIF(it->>'frequency_kind', '') IS NOT NULL
             AND it->>'frequency_kind' NOT IN ('daily', 'every_other', 'weekly_n'))
        OR (NULLIF(it->>'per_week', '') IS NOT NULL AND it->>'per_week' !~ '^[1-7]$')
        OR (NULLIF(it->>'exercise_id', '') IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM public.exercise_catalog ec WHERE ec.id::text = it->>'exercise_id'))
    ) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'invalid_plan');
    END IF;
  END IF;

  v_payload := jsonb_build_object('lesson_id', p_lesson_id, 'class_items', v_class_items, 'plan', v_plan);

  SELECT * INTO v_existing FROM public.lesson_completion_requests
  WHERE trainer_id = v_trainer AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
    END IF;
    RETURN v_existing.response;
  END IF;

  SELECT m.name INTO v_member_name FROM public.members m WHERE m.id = v_lesson.member_id;

  -- ① 플랜 생성 (검증 실패는 아무것도 남기지 않고 코드로 돌려준다)
  IF v_plan IS NOT NULL THEN
    v_plan_request := public.data_v2_plan_request_id(p_request_id);
    v_plan_start := COALESCE((v_plan->>'starts_on')::date, v_today);
    v_lesson_result := public.create_homework_v2(
      v_plan_request,
      v_lesson.member_id,
      v_plan->>'why',
      v_plan->>'token',
      (v_plan->>'token_expires_at')::timestamptz,
      v_plan->'items',
      NULLIF(v_plan->>'assignment_purpose', ''),
      NULLIF(v_plan->>'burden_budget_seconds', '')::integer,
      NULLIF(v_plan->>'source_homework_id', '')::uuid
    );
    IF v_lesson_result->>'success' IS DISTINCT FROM 'true' THEN
      RETURN jsonb_build_object('success', false, 'reason', COALESCE(v_lesson_result->>'reason', 'invalid_plan'));
    END IF;
    v_plan_id := (v_lesson_result->>'id')::uuid;
    v_plan_token := v_plan->>'token';
    v_plan_expires := (v_plan->>'token_expires_at')::timestamptz;
    v_plan_why := btrim(v_plan->>'why');

    UPDATE public.homework_items hi
       SET exercise_id = NULLIF(it->>'exercise_id', '')::uuid,
           frequency_kind = NULLIF(it->>'frequency_kind', ''),
           per_week = NULLIF(it->>'per_week', '')::smallint,
           starts_on = COALESCE(NULLIF(it->>'starts_on', '')::date, v_plan_start)
      FROM jsonb_array_elements(v_plan->'items') AS it
     WHERE hi.homework_id = v_plan_id
       AND hi.order_index = (it->>'order_index')::integer;

    UPDATE public.homework
       SET lesson_id = p_lesson_id,
           ends_on = COALESCE((v_plan->>'ends_on')::date, ends_on),
           plan_state = 'active',
           updated_at = clock_timestamp()
     WHERE id = v_plan_id;

    -- 이전 active 플랜 종료 (과거 이행률 분모는 건드리지 않는다)
    UPDATE public.homework
       SET plan_state = 'ended',
           ends_on = LEAST(COALESCE(ends_on, v_plan_start - 1), v_plan_start - 1),
           updated_at = clock_timestamp()
     WHERE member_id = v_lesson.member_id
       AND trainer_id = v_trainer
       AND id <> v_plan_id
       AND plan_state = 'active';

    v_homework_id := v_plan_id;
    v_plan_message := v_member_name || '님, 오늘 수업 고생하셨습니다.'
      || E'\n\n이번 주 숙제 전달드립니다:\n"' || v_plan_why || '"'
      || E'\n\n아래 링크에서 동작 확인하시고, 수업 전까지 편하게 기록 한 줄 남겨주세요.'
      || E'\n(로그인 없이 제출됩니다)\n\n링크: /h/' || v_plan_token;
  ELSE
    SELECT h.id INTO v_homework_id FROM public.homework h
    WHERE h.member_id = v_lesson.member_id AND h.trainer_id = v_trainer
    ORDER BY h.created_at DESC LIMIT 1;
    IF v_homework_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'reason', 'plan_required');
    END IF;
  END IF;

  -- ② 수업 완료 (기존 계약 그대로: 패키지 1회 차감, 재시도 멱등)
  v_lesson_result := public.complete_lesson(p_lesson_id);
  IF v_lesson_result->>'success' IS DISTINCT FROM 'true' THEN
    -- 여기까지의 쓰기(플랜)를 남기지 않는다.
    RAISE EXCEPTION 'complete_lesson failed: %', COALESCE(v_lesson_result->>'reason', 'unknown');
  END IF;

  -- ③ 수업 운동 줄 + 동작 기록
  INSERT INTO public.workouts (trainer_id, homework_id, performed_on, kind, coach_trainer_id, lesson_id, request_id)
  VALUES (v_trainer, v_homework_id, (v_lesson.starts_at AT TIME ZONE 'Asia/Seoul')::date, 'class',
          v_trainer, p_lesson_id, p_request_id)
  ON CONFLICT (homework_id, performed_on, kind) DO UPDATE
    SET coach_trainer_id = EXCLUDED.coach_trainer_id,
        lesson_id = COALESCE(workouts.lesson_id, EXCLUDED.lesson_id)
  RETURNING * INTO v_workout;

  DELETE FROM public.workout_items wi
  WHERE wi.workout_id = v_workout.id
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_class_items) AS it
      WHERE (it->>'exercise_id')::uuid = wi.exercise_id
    );

  INSERT INTO public.workout_items (
    workout_id, exercise_id, completed, done_sets, done_reps, done_seconds,
    intensity, measured_value, pain_body_part_id, pain_side, pain_score, numbness)
  SELECT v_workout.id, (it->>'exercise_id')::uuid,
         COALESCE((it->>'completed')::boolean, true),
         NULLIF(it->>'done_sets', '')::smallint,
         NULLIF(it->>'done_reps', '')::smallint,
         NULLIF(it->>'done_seconds', '')::integer,
         NULLIF(btrim(COALESCE(it->>'intensity', '')), ''),
         NULLIF(it->>'measured_value', '')::numeric,
         NULLIF(it->>'pain_body_part_id', ''),
         NULLIF(it->>'pain_side', ''),
         NULLIF(it->>'pain_score', '')::smallint,
         COALESCE((it->>'numbness')::boolean, false)
  FROM jsonb_array_elements(v_class_items) AS it
  ON CONFLICT (workout_id, exercise_id) DO UPDATE
    SET completed = EXCLUDED.completed,
        done_sets = EXCLUDED.done_sets,
        done_reps = EXCLUDED.done_reps,
        done_seconds = EXCLUDED.done_seconds,
        intensity = EXCLUDED.intensity,
        measured_value = EXCLUDED.measured_value,
        pain_body_part_id = EXCLUDED.pain_body_part_id,
        pain_side = EXCLUDED.pain_side,
        pain_score = EXCLUDED.pain_score,
        numbness = EXCLUDED.numbness;

  FOR rec IN SELECT id FROM public.workout_items WHERE workout_id = v_workout.id LOOP
    PERFORM public.data_v2_raise_risk_alerts(rec.id);
  END LOOP;

  v_response := jsonb_build_object('success', true,
    'lesson', jsonb_build_object('id', v_lesson.id, 'status', 'completed',
      'startsAt', v_lesson.starts_at, 'memberId', v_lesson.member_id),
    'packageRemaining', (v_lesson_result->>'package_remaining')::integer,
    'workoutId', v_workout.id,
    'plan', CASE WHEN v_plan_id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_plan_id, 'token', v_plan_token, 'tokenExpiresAt', v_plan_expires,
      'why', v_plan_why, 'urlPath', '/h/' || v_plan_token, 'message', v_plan_message) END,
    'alerts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', ra.id, 'reason', ra.reason)), '[]'::jsonb)
               FROM public.risk_alerts ra
               WHERE ra.workout_item_id IN (SELECT id FROM public.workout_items WHERE workout_id = v_workout.id)));

  INSERT INTO public.lesson_completion_requests (trainer_id, request_id, request_payload, response, lesson_id)
  VALUES (v_trainer, p_request_id, v_payload, v_response, p_lesson_id);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_exercise_catalog_version()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IN ('published', 'archived')
     AND (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RAISE EXCEPTION 'Create a new exercise content version instead of editing a published version';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('published', 'archived') AND NEW.status = 'draft' THEN
    RAISE EXCEPTION 'Published exercise versions cannot become drafts';
  END IF;
  IF NEW.status = 'published' AND (
    NULLIF(btrim(NEW.source_note), '') IS NULL OR NULLIF(btrim(NEW.reviewed_by), '') IS NULL
    OR NEW.reviewed_at IS NULL OR NEW.reviewed_at > now()
    OR (NEW.media_url IS NOT NULL AND (NEW.media_url !~ '^https://' OR NULLIF(btrim(NEW.media_alt), '') IS NULL))
  ) THEN
    RAISE EXCEPTION 'Exercise publication requires source, reviewer, review date and media description';
  END IF;
  RETURN NEW;
END;
$$;
