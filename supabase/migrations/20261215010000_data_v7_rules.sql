-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v7 2단계 — ERD v7 업무 규칙 (시뮬레이션 v6 100개 · v7 공유 100개에서 확인한 규칙)
--
--  1. 수업 예약 출석 상태에 결석(absent) · 연기(postponed) 추가. 연기된 예약은 시간 칸을 비운다.
--  2. 숙제는 같은 플랜 · 같은 날 1줄, 수업은 예약 1건 = 1줄 (같은 날 수업 2번 가능).
--     workouts_day_key 를 부분 UNIQUE 두 개로 바꾸고, 그 키를 쓰는 RPC 4개를 같은 거래에서 고친다.
--  3. 플랜 교체 때 이전 플랜 종료일은 그 플랜의 마지막 기록일보다 앞당기지 않는다.
--  4. 통증 +3 알림은 이번 통증이 5점 이상일 때만 (1→4 같은 낮은 통증 소음 제거).
--  5. 동작 이름 UNIQUE 는 공통 라이브러리 안, 센터 안에서만 (가져온 복사본은 이름이 같아도 됨).
--  6. 플랜에는 우리 센터 동작 + 공통 라이브러리 동작만 (남의 센터 동작은 가져온 뒤에).
--  7. 새 RPC: 신체 측정 · 몸 상태 평가 · 관리 상태 · 플랜 대상 · 동작 공유/가져오기 · 노쇼 자동 처리.
--
-- 이 파일은 지금 앱이 부르는 RPC 의 이름·인자·응답 모양을 바꾸지 않는다.
-- 롤백: supabase/migrations/rollback/20261215010000_data_v7_rules.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. 수업 예약 상태 ───────────────────────────────────────────────────────
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_status_chk;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_status_chk
  CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled', 'absent', 'postponed'));

ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_no_overlap;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_no_overlap EXCLUDE USING gist (
  trainer_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status NOT IN ('cancelled', 'postponed'));

-- ── 2. 운동 하루 키 ─────────────────────────────────────────────────────────
ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_day_key;
CREATE UNIQUE INDEX IF NOT EXISTS workouts_home_day_key
  ON public.workouts (homework_id, performed_on) WHERE kind = 'home';
CREATE UNIQUE INDEX IF NOT EXISTS workouts_class_lesson_key
  ON public.workouts (lesson_id) WHERE kind = 'class';

-- ── 5. 동작 이름 UNIQUE 범위 ───────────────────────────────────────────────
ALTER TABLE public.exercise_catalog DROP CONSTRAINT IF EXISTS exercise_catalog_name_content_version_key;
CREATE UNIQUE INDEX IF NOT EXISTS exercise_catalog_library_name_key
  ON public.exercise_catalog (name, content_version) WHERE center_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS exercise_catalog_center_name_key
  ON public.exercise_catalog (center_id, name, content_version)
  WHERE center_id IS NOT NULL AND source_exercise_id IS NULL;

-- ── 기존 함수 수정 (본문은 원본 그대로, 표시한 줄만 바뀜) ───────────────────

-- set_lesson_status: 결석 · 연기도 받는다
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
  IF p_status IS NULL OR p_status NOT IN ('scheduled', 'no_show', 'cancelled', 'absent', 'postponed') THEN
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

-- data_v2_raise_risk_alerts: +3 상승은 5점 이상일 때만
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

    IF v_prev IS NOT NULL AND (v_item.pain_score - v_prev) >= 3
       AND v_item.pain_score >= 5 THEN  -- v7: 낮은 통증의 +3 은 알림 안 함
      INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
      VALUES (v_workout.trainer_id, v_item.id, 'pain_jump')
      ON CONFLICT (workout_item_id, reason) DO NOTHING;
    END IF;
  END IF;
END;
$$;

-- submit_workout: 숙제 하루 키를 부분 UNIQUE 로 + 끝난 플랜 기간 밖 기록 거절(plan_ended)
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
  -- v7: 새 플랜으로 바뀐 뒤 옛 링크로는 끝난 날 이후를 기록할 수 없다 (기록은 플랜 기간 안)
  IF v_hw.plan_state = 'ended' AND v_hw.ends_on IS NOT NULL AND v_day > v_hw.ends_on THEN
    RETURN jsonb_build_object('success', false, 'reason', 'plan_ended');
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
  ON CONFLICT (homework_id, performed_on) WHERE kind = 'home' DO UPDATE  -- v7: 숙제 하루 1줄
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

-- data_v2_mirror_submission: 숙제 하루 키를 부분 UNIQUE 로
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
    ON CONFLICT (homework_id, performed_on) WHERE kind = 'home' DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

-- complete_lesson_with_plan: 수업 키 · 이전 플랜 종료일 규칙 · 결석/연기 마무리 거절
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
  IF v_lesson.status IN ('cancelled', 'no_show', 'absent', 'postponed') THEN  -- v7: 결석 · 연기도 마무리 불가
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
            AND NOT EXISTS (SELECT 1 FROM public.exercise_catalog ec WHERE ec.id::text = it->>'exercise_id'
                              -- v7: 플랜 동작은 공통 라이브러리 또는 우리 센터 동작만 (남의 센터 동작은 가져온 뒤에)
                              AND (ec.center_id IS NULL
                                   OR ec.center_id = (SELECT p.center_id FROM public.profiles p WHERE p.id = v_trainer))))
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
           ends_on = GREATEST(  -- v7: 마지막 기록일 · 작성일보다 앞당기지 않음
             LEAST(COALESCE(ends_on, v_plan_start - 1), v_plan_start - 1),
             (created_at AT TIME ZONE 'Asia/Seoul')::date,
             (SELECT max(w.performed_on) FROM public.workouts w WHERE w.homework_id = homework.id)),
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
  ON CONFLICT (lesson_id) WHERE kind = 'class' DO UPDATE  -- v7: 예약 1건 = 수업 1줄 (같은 날 2번 가능)
    SET coach_trainer_id = EXCLUDED.coach_trainer_id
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

-- guard_exercise_catalog_version: 공유 상태 변경은 내용 수정이 아님
CREATE OR REPLACE FUNCTION public.guard_exercise_catalog_version()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IN ('published', 'archived')
     AND (to_jsonb(NEW) - 'status' - 'updated_at' - 'share_state' - 'shared_at')
       IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'share_state' - 'shared_at') THEN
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

-- ── 6. 플랜 동작은 우리 센터 + 공통 라이브러리만, 복사본이 플랜에 쓰이면 원작자 +2점 ──
CREATE OR REPLACE FUNCTION public.data_v7_award_points(
  p_trainer_id uuid, p_reason text, p_points integer, p_import_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_trainer_id IS NULL THEN RETURN; END IF;
  -- 같은 강사의 순번을 한 줄로 세운다 (동시 지급에도 순번 충돌 없음)
  PERFORM pg_advisory_xact_lock(hashtextextended('data_v7_points:' || p_trainer_id::text, 0));
  INSERT INTO public.trainer_point_ledger (trainer_id, seq, occurred_on, reason, points, import_id)
  SELECT p_trainer_id, COALESCE(max(l.seq), 0) + 1, public.data_v7_today(), p_reason, p_points, p_import_id
  FROM public.trainer_point_ledger l WHERE l.trainer_id = p_trainer_id
  ON CONFLICT (import_id, reason) DO NOTHING;               -- 같은 근거 · 같은 사유는 한 번만
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_award_points(uuid, text, integer, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.data_v7_guard_plan_exercise()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ex_center uuid;
  v_my_center uuid;
BEGIN
  IF NEW.exercise_id IS NULL THEN RETURN NEW; END IF;
  SELECT ec.center_id INTO v_ex_center FROM public.exercise_catalog ec WHERE ec.id = NEW.exercise_id;
  IF v_ex_center IS NULL THEN RETURN NEW; END IF;          -- 공통 라이브러리
  SELECT p.center_id INTO v_my_center
  FROM public.homework h JOIN public.profiles p ON p.id = h.trainer_id
  WHERE h.id = NEW.homework_id;
  IF v_my_center IS DISTINCT FROM v_ex_center THEN
    RAISE EXCEPTION 'exercise_not_in_center' USING ERRCODE = 'check_violation',
      HINT = '다른 센터 동작은 import_exercise 로 가져온 뒤에 플랜에 쓸 수 있습니다.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_guard_plan_exercise() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_guard_plan_exercise ON public.homework_items;
CREATE TRIGGER data_v7_guard_plan_exercise
  BEFORE INSERT OR UPDATE OF exercise_id, homework_id ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_guard_plan_exercise();

CREATE OR REPLACE FUNCTION public.data_v7_points_on_plan_use()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  rec record;
BEGIN
  IF NEW.exercise_id IS NULL THEN RETURN NEW; END IF;
  FOR rec IN
    SELECT i.id AS import_id, src.author_trainer_id
    FROM public.exercise_imports i
    JOIN public.exercise_catalog src ON src.id = i.source_exercise_id
    WHERE i.copy_exercise_id = NEW.exercise_id
  LOOP
    PERFORM public.data_v7_award_points(rec.author_trainer_id, 'used_in_plan', 2, rec.import_id);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_points_on_plan_use() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_points_on_plan_use ON public.homework_items;
CREATE TRIGGER data_v7_points_on_plan_use
  AFTER INSERT OR UPDATE OF exercise_id ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_points_on_plan_use();

-- ── 7-1. 신체 측정 (같은 날 다시 보내면 그 줄을 고친다) ─────────────────────
CREATE OR REPLACE FUNCTION public.add_member_body_measurement(
  p_member_id uuid,
  p_measured_on date,
  p_height_cm numeric DEFAULT NULL,
  p_weight_kg numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_row public.member_body_measurements%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_measured_on IS NULL OR p_measured_on > public.data_v7_today() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;
  IF (p_height_cm IS NULL AND p_weight_kg IS NULL)
     OR (p_height_cm IS NOT NULL AND p_height_cm NOT BETWEEN 50 AND 250)
     OR (p_weight_kg IS NOT NULL AND p_weight_kg NOT BETWEEN 10 AND 300) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_value');
  END IF;
  PERFORM 1 FROM public.members m WHERE m.id = p_member_id AND m.trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'member_not_found');
  END IF;

  SELECT * INTO v_row FROM public.member_body_measurements
  WHERE member_id = p_member_id AND measured_on = p_measured_on;
  IF FOUND THEN
    IF v_row.height_cm IS NOT DISTINCT FROM p_height_cm AND v_row.weight_kg IS NOT DISTINCT FROM p_weight_kg THEN
      RETURN jsonb_build_object('success', true, 'replayed', true, 'measurement', to_jsonb(v_row));
    END IF;
    UPDATE public.member_body_measurements
       SET height_cm = p_height_cm, weight_kg = p_weight_kg, updated_at = clock_timestamp()
     WHERE member_id = p_member_id AND seq = v_row.seq
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.member_body_measurements (member_id, seq, trainer_id, measured_on, height_cm, weight_kg)
    SELECT p_member_id, COALESCE(max(b.seq), 0) + 1, v_trainer, p_measured_on, p_height_cm, p_weight_kg
    FROM public.member_body_measurements b WHERE b.member_id = p_member_id
    RETURNING * INTO v_row;
  END IF;
  RETURN jsonb_build_object('success', true, 'replayed', false, 'measurement', to_jsonb(v_row));
END;
$$;

-- ── 7-2. 몸 상태 평가: 경과를 한 줄 쌓고, 가장 최근 평가를 현재 심한 정도로 둔다 ──
CREATE OR REPLACE FUNCTION public.assess_member_condition(
  p_condition_id uuid,
  p_severity text,
  p_assessed_on date DEFAULT NULL,
  p_pain_score smallint DEFAULT NULL,
  p_rom_value numeric DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_on date := COALESCE(p_assessed_on, public.data_v7_today());
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_condition public.member_conditions%ROWTYPE;
  v_row public.member_condition_progress%ROWTYPE;
  v_latest date;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_severity IS NULL OR p_severity NOT IN ('mild', 'moderate', 'severe') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_severity');
  END IF;
  IF (p_pain_score IS NOT NULL AND p_pain_score NOT BETWEEN 0 AND 10)
     OR (p_rom_value IS NOT NULL AND p_rom_value < 0)
     OR (v_note IS NOT NULL AND char_length(v_note) > 500) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_value');
  END IF;
  SELECT * INTO v_condition FROM public.member_conditions
  WHERE id = p_condition_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
  END IF;
  IF v_condition.care_state = 'ended' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
  END IF;
  IF v_on > public.data_v7_today() OR (v_condition.started_on IS NOT NULL AND v_on < v_condition.started_on) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;

  INSERT INTO public.member_condition_progress
    (condition_id, assessed_on, member_id, trainer_id, severity, pain_score, rom_value, note)
  VALUES (v_condition.id, v_on, v_condition.member_id, v_trainer, p_severity, p_pain_score, p_rom_value, v_note)
  ON CONFLICT (condition_id, assessed_on) DO UPDATE
    SET severity = EXCLUDED.severity, pain_score = EXCLUDED.pain_score,
        rom_value = EXCLUDED.rom_value, note = EXCLUDED.note, updated_at = clock_timestamp()
  RETURNING * INTO v_row;

  SELECT max(assessed_on) INTO v_latest FROM public.member_condition_progress WHERE condition_id = v_condition.id;
  IF v_on >= v_latest AND v_condition.severity IS DISTINCT FROM p_severity THEN
    PERFORM set_config('data_v7.skip_progress_mirror', 'on', true);
    UPDATE public.member_conditions SET severity = p_severity, updated_at = clock_timestamp()
     WHERE id = v_condition.id;
    PERFORM set_config('data_v7.skip_progress_mirror', 'off', true);
  END IF;
  RETURN jsonb_build_object('success', true, 'progress', to_jsonb(v_row));
END;
$$;

-- ── 7-3. 관리 상태: 관리 중 ↔ 유지 관리, 관리 종료(되돌리지 않음) ──────────
CREATE OR REPLACE FUNCTION public.set_member_condition_care(
  p_condition_id uuid,
  p_care_state text,
  p_on date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_on date := COALESCE(p_on, public.data_v7_today());
  v_condition public.member_conditions%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_care_state IS NULL OR p_care_state NOT IN ('active', 'maintenance', 'ended') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_care_state');
  END IF;
  SELECT * INTO v_condition FROM public.member_conditions
  WHERE id = p_condition_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
  END IF;
  IF v_condition.care_state = p_care_state THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'condition', to_jsonb(v_condition));
  END IF;
  IF v_condition.care_state = 'ended' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
  END IF;
  IF p_care_state = 'ended' AND (v_on > public.data_v7_today()
       OR (v_condition.started_on IS NOT NULL AND v_on < v_condition.started_on)) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;
  UPDATE public.member_conditions
     SET care_state = p_care_state,
         care_ended_on = CASE WHEN p_care_state = 'ended' THEN v_on END,
         updated_at = clock_timestamp()
   WHERE id = v_condition.id
  RETURNING * INTO v_condition;
  RETURN jsonb_build_object('success', true, 'replayed', false, 'condition', to_jsonb(v_condition));
END;
$$;

-- ── 7-4. 플랜 대상 몸 상태 (통째로 바꿈 · 같은 요청은 같은 결과) ────────────
CREATE OR REPLACE FUNCTION public.set_plan_targets(
  p_homework_id uuid,
  p_targets jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_hw public.homework%ROWTYPE;
  v_targets jsonb := COALESCE(p_targets, '[]'::jsonb);
  t jsonb;
  v_cond public.member_conditions%ROWTYPE;
  v_goal text;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF jsonb_typeof(v_targets) <> 'array' OR jsonb_array_length(v_targets) > 10 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_targets');
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_targets) e
             WHERE jsonb_typeof(e) <> 'object'
                OR (e->>'condition_id') IS NULL
                OR (e->>'condition_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                OR char_length(COALESCE(e->>'goal', '')) > 200)
     OR jsonb_array_length(v_targets) <> (SELECT count(DISTINCT (e->>'condition_id')::uuid) FROM jsonb_array_elements(v_targets) e) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_targets');
  END IF;
  SELECT * INTO v_hw FROM public.homework WHERE id = p_homework_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'plan_not_found');
  END IF;

  FOR t IN SELECT * FROM jsonb_array_elements(v_targets) LOOP
    SELECT * INTO v_cond FROM public.member_conditions
    WHERE id = (t->>'condition_id')::uuid AND trainer_id = v_trainer AND member_id = v_hw.member_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
    END IF;
    -- 관리 종료된 상태는 새로 대상으로 넣을 수 없다 (이미 연결된 것은 유지 가능)
    IF v_cond.care_state = 'ended' AND NOT EXISTS (
         SELECT 1 FROM public.plan_target_conditions x
         WHERE x.homework_id = v_hw.id AND x.condition_id = v_cond.id) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
    END IF;
  END LOOP;

  DELETE FROM public.plan_target_conditions x
  WHERE x.homework_id = v_hw.id
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_targets) e
                    WHERE (e->>'condition_id')::uuid = x.condition_id);
  FOR t IN SELECT * FROM jsonb_array_elements(v_targets) LOOP
    v_goal := NULLIF(btrim(COALESCE(t->>'goal', '')), '');
    INSERT INTO public.plan_target_conditions (homework_id, condition_id, member_id, trainer_id, goal)
    VALUES (v_hw.id, (t->>'condition_id')::uuid, v_hw.member_id, v_trainer, v_goal)
    ON CONFLICT (homework_id, condition_id) DO UPDATE SET goal = EXCLUDED.goal;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'targets',
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('conditionId', x.condition_id, 'goal', x.goal)
                               ORDER BY x.created_at, x.condition_id), '[]'::jsonb)
     FROM public.plan_target_conditions x WHERE x.homework_id = v_hw.id));
END;
$$;

-- ── 7-5. 동작 공유 · 공유 취소 · 가져오기 ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.share_exercise(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_ex public.exercise_catalog%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT * INTO v_ex FROM public.exercise_catalog WHERE id = p_exercise_id FOR UPDATE;
  IF NOT FOUND OR v_ex.author_trainer_id IS DISTINCT FROM v_trainer OR v_ex.center_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_own_exercise');
  END IF;
  IF v_ex.source_exercise_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'copy_cannot_be_shared');
  END IF;
  IF v_ex.status = 'archived' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.exercise_body_parts b WHERE b.exercise_id = v_ex.id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'body_parts_required');
  END IF;
  IF v_ex.share_state = 'shared' THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'sharedAt', v_ex.shared_at);
  END IF;
  PERFORM set_config('data_v7.share_rpc', 'on', true);
  UPDATE public.exercise_catalog SET share_state = 'shared', shared_at = clock_timestamp()
   WHERE id = v_ex.id RETURNING * INTO v_ex;
  PERFORM set_config('data_v7.share_rpc', 'off', true);
  RETURN jsonb_build_object('success', true, 'replayed', false, 'sharedAt', v_ex.shared_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.unshare_exercise(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_ex public.exercise_catalog%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT * INTO v_ex FROM public.exercise_catalog WHERE id = p_exercise_id FOR UPDATE;
  IF NOT FOUND OR v_ex.author_trainer_id IS DISTINCT FROM v_trainer THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_own_exercise');
  END IF;
  IF v_ex.share_state = 'private' THEN
    RETURN jsonb_build_object('success', true, 'replayed', true);
  END IF;
  -- 이미 가져간 복사본은 가져간 센터 소유라 그대로 남는다.
  PERFORM set_config('data_v7.share_rpc', 'on', true);
  UPDATE public.exercise_catalog SET share_state = 'private', shared_at = NULL WHERE id = v_ex.id;
  PERFORM set_config('data_v7.share_rpc', 'off', true);
  RETURN jsonb_build_object('success', true, 'replayed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_exercise(p_source_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_center uuid;
  v_src public.exercise_catalog%ROWTYPE;
  v_import public.exercise_imports%ROWTYPE;
  v_copy uuid;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT p.center_id INTO v_center FROM public.profiles p WHERE p.id = v_trainer;
  IF v_center IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'center_required');
  END IF;
  -- 같은 사람의 같은 원본 가져오기를 한 줄로 세운다 (재시도 · 동시 요청)
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'data_v7_import:' || v_trainer::text || ':' || COALESCE(p_source_exercise_id::text, ''), 0));

  SELECT * INTO v_import FROM public.exercise_imports
  WHERE source_exercise_id = p_source_exercise_id AND importer_trainer_id = v_trainer;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'alreadyImported', true,
      'importId', v_import.id, 'copyExerciseId', v_import.copy_exercise_id);
  END IF;

  SELECT * INTO v_src FROM public.exercise_catalog WHERE id = p_source_exercise_id FOR SHARE;
  IF NOT FOUND OR v_src.share_state <> 'shared' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_not_shared');
  END IF;
  IF v_src.center_id = v_center THEN
    RETURN jsonb_build_object('success', false, 'reason', 'own_center_exercise');
  END IF;

  PERFORM set_config('data_v7.share_rpc', 'on', true);
  INSERT INTO public.exercise_catalog (
    name, aliases, category, tags, equipment, default_cue, default_effort_kind,
    default_rep_count, default_hold_seconds, media_url, media_alt, source_note, content_version,
    status, reviewed_by, reviewed_at, center_id, measure_unit, better_direction, is_assessment,
    author_trainer_id, source_exercise_id)
  VALUES (
    v_src.name, v_src.aliases, v_src.category, v_src.tags, v_src.equipment, v_src.default_cue,
    v_src.default_effort_kind, v_src.default_rep_count, v_src.default_hold_seconds, v_src.media_url,
    v_src.media_alt, v_src.source_note, v_src.content_version, v_src.status, v_src.reviewed_by,
    v_src.reviewed_at, v_center, v_src.measure_unit, v_src.better_direction, v_src.is_assessment,
    v_trainer, v_src.id)
  RETURNING id INTO v_copy;
  PERFORM set_config('data_v7.share_rpc', 'off', true);

  INSERT INTO public.exercise_body_parts (exercise_id, body_part_id, role)
  SELECT v_copy, b.body_part_id, b.role FROM public.exercise_body_parts b WHERE b.exercise_id = v_src.id;

  INSERT INTO public.exercise_imports (source_exercise_id, importer_trainer_id, copy_exercise_id)
  VALUES (v_src.id, v_trainer, v_copy)
  RETURNING * INTO v_import;

  PERFORM public.data_v7_award_points(v_src.author_trainer_id, 'import_received', 1, v_import.id);

  RETURN jsonb_build_object('success', true, 'alreadyImported', false,
    'importId', v_import.id, 'copyExerciseId', v_copy);
END;
$$;

-- ── 7-6. 지난 '예정' 예약을 노쇼로 (예약 작업 · 관리자 전용) ────────────────
CREATE OR REPLACE FUNCTION public.data_v7_auto_no_show(p_today date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := COALESCE(p_today, public.data_v7_today());
  v_count integer;
BEGIN
  UPDATE public.lessons
     SET status = 'no_show', updated_at = clock_timestamp()
   WHERE status = 'scheduled'
     AND (ends_at AT TIME ZONE 'Asia/Seoul')::date < v_today;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_auto_no_show(date) FROM PUBLIC, anon, authenticated;

-- ── 권한: 강사 RPC 는 로그인한 강사만 ───────────────────────────────────────
REVOKE ALL ON FUNCTION public.add_member_body_measurement(uuid, date, numeric, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assess_member_condition(uuid, text, date, smallint, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_member_condition_care(uuid, text, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_plan_targets(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.share_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unshare_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_exercise(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_member_body_measurement(uuid, date, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assess_member_condition(uuid, text, date, smallint, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_condition_care(uuid, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_plan_targets(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.share_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unshare_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_exercise(uuid) TO authenticated;
