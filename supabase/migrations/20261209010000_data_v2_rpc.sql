-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 2단계 — RPC (원자성·멱등성·소유권 재확인)
--
-- 근거: docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md §3
--
-- 원칙
--  * 모든 쓰기 RPC 는 한 트랜잭션, request_id 멱등, 실패는 짧은 영문 코드 문자열.
--  * 기존 RPC(open_homework, open_homework_checked, submit_homework_feedback(_v2),
--    create_homework(_v2), report_homework_event, complete_lesson 등)의 정의·시그니처·
--    응답은 한 글자도 바꾸지 않는다. 새 테이블로의 이중 기록은 기존 테이블의
--    AFTER INSERT 트리거(§10)로 붙인다 — 함수 본문을 덮어쓰지 않으므로 기존 계약
--    테스트(pg_get_functiondef 비교)가 그대로 통과한다.
--  * 회원(토큰)은 테이블에 직접 접근하지 않는다. 전부 SECURITY DEFINER RPC 로만.
--  * member_conditions 는 민감정보: 토큰 RPC 응답에 절대 넣지 않는다.
--
-- 운영 Supabase 에는 적용하지 않는다. 로컬 PGlite 검증만 한다.
-- 롤백: supabase/migrations/rollback/20261209010000_data_v2_rpc.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 0. 내부 멱등 원장(비공개, Data API 권한 없음) ────────────────────────────
CREATE TABLE IF NOT EXISTS public.lesson_completion_requests (
  trainer_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id      uuid NOT NULL,
  request_payload jsonb NOT NULL,
  response        jsonb NOT NULL,
  lesson_id       uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trainer_id, request_id)
);

CREATE TABLE IF NOT EXISTS public.workout_requests (
  homework_id     uuid NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  request_id      uuid NOT NULL,
  request_payload jsonb NOT NULL,
  response        jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (homework_id, request_id)
);

ALTER TABLE public.lesson_completion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lesson_completion_requests, public.workout_requests
  FROM PUBLIC, anon, authenticated;

-- ── 1. 내부 도우미: 위험 알림 규칙 ─────────────────────────────────────────
--  pain_high : pain_score >= 7
--  pain_jump : 같은 회원의 직전 통증(수행일·생성시각 순, 수업·숙제 모두) 대비 +3 이상.
--              부위가 있으면 같은 부위, 없으면 같은 동작과 비교한다.
--  numbness  : 저림 = true
--  같은 항목·같은 사유는 한 번만 (UNIQUE (workout_item_id, reason)).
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
REVOKE ALL ON FUNCTION public.data_v2_raise_risk_alerts(uuid) FROM PUBLIC, anon, authenticated;

-- 플랜 생성 요청 ID 파생(complete_lesson_with_plan 재시도가 같은 플랜을 가리키게).
CREATE OR REPLACE FUNCTION public.data_v2_plan_request_id(p_request_id uuid)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT (substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' || substr(h, 13, 4) || '-'
          || substr(h, 17, 4) || '-' || substr(h, 21, 12))::uuid
  FROM (SELECT md5(p_request_id::text || ':data_v2_plan') AS h) AS d
$$;
REVOKE ALL ON FUNCTION public.data_v2_plan_request_id(uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. save_lesson_precheck (회원 토큰) ─────────────────────────────────────
-- 토큰의 회원에게 가장 가까운 미래 scheduled 수업에 사전 체크를 저장한다.
-- 같은 payload 재호출은 prechecked_at 을 바꾸지 않는다(상태 멱등).
CREATE OR REPLACE FUNCTION public.save_lesson_precheck(
  p_token text,
  p_condition text,
  p_pain integer DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_lesson public.lessons%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_changed boolean;
BEGIN
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;
  IF p_condition IS NULL OR p_condition NOT IN ('good', 'ok', 'bad') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_condition');
  END IF;
  IF p_pain IS NOT NULL AND (p_pain < 0 OR p_pain > 10) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_pain');
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked');
  END IF;
  IF v_hw.token_expires_at <= v_now THEN
    RETURN jsonb_build_object('success', false, 'reason', 'expired');
  END IF;

  SELECT * INTO v_lesson FROM public.lessons
  WHERE member_id = v_hw.member_id
    AND trainer_id = v_hw.trainer_id
    AND status = 'scheduled'
    AND starts_at > v_now
  ORDER BY starts_at
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'no_upcoming_lesson');
  END IF;

  v_changed := v_lesson.precheck_condition IS DISTINCT FROM p_condition
            OR v_lesson.precheck_pain IS DISTINCT FROM p_pain::smallint;

  UPDATE public.lessons
     SET precheck_condition = p_condition,
         precheck_pain = p_pain::smallint,
         prechecked_at = CASE WHEN v_changed THEN v_now ELSE v_lesson.prechecked_at END,
         updated_at = CASE WHEN v_changed THEN v_now ELSE updated_at END
   WHERE id = v_lesson.id
  RETURNING * INTO v_lesson;

  RETURN jsonb_build_object('success', true, 'replayed', NOT v_changed,
    'lesson_id', v_lesson.id, 'starts_at', v_lesson.starts_at,
    'condition', v_lesson.precheck_condition, 'pain', v_lesson.precheck_pain,
    'prechecked_at', v_lesson.prechecked_at);
END;
$$;
REVOKE ALL ON FUNCTION public.save_lesson_precheck(text, text, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_lesson_precheck(text, text, integer, uuid) TO anon, authenticated;

-- ── 3. submit_workout (회원 토큰) ──────────────────────────────────────────
-- (homework, 수행일, 'home') 한 줄 upsert + 동작별 기록. 같은 request_id 재시도는 같은 응답.
-- 플랜 밖 동작(중단된 항목 포함)은 exercise_not_in_plan.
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
REVOKE ALL ON FUNCTION public.submit_workout(text, date, jsonb, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_workout(text, date, jsonb, text, text, uuid) TO anon, authenticated;

-- ── 4. complete_lesson_with_plan (강사) ────────────────────────────────────
-- ① 플랜(숙제) 생성 ② 수업 완료(기존 complete_lesson 재사용: 패키지 1회 차감·멱등)
-- ③ 수업 운동 줄 + 동작 기록 ④ 이전 active 플랜 종료. 한 트랜잭션.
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
REVOKE ALL ON FUNCTION public.complete_lesson_with_plan(uuid, jsonb, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_lesson_with_plan(uuid, jsonb, jsonb, uuid) TO authenticated;

-- ── 5. review_workouts (강사, 1탭 일괄 확인) ───────────────────────────────
-- 같은 요청을 다시 보내도 reviewed_at 을 덮어쓰지 않는다(상태 멱등). 이미 확인한 줄은
-- alreadyReviewed 로 돌려준다. 별도 원장을 두지 않는 이유: 남는 상태가 reviewed_* 뿐이라
-- 재실행 결과가 항상 현재 상태에서 결정된다.
CREATE OR REPLACE FUNCTION public.review_workouts(
  p_workout_ids uuid[],
  p_comment text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_comment text := NULLIF(btrim(COALESCE(p_comment, '')), '');
  v_ids uuid[];
  v_owned integer;
  v_before integer;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;
  IF v_comment IS NOT NULL AND char_length(v_comment) > 300 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_comment');
  END IF;
  IF p_workout_ids IS NULL OR COALESCE(array_ndims(p_workout_ids), 1) <> 1
     OR cardinality(p_workout_ids) NOT BETWEEN 1 AND 50
     OR EXISTS (SELECT 1 FROM unnest(p_workout_ids) AS x(id) WHERE id IS NULL)
     OR cardinality(p_workout_ids) <> (SELECT count(DISTINCT id) FROM unnest(p_workout_ids) AS x(id)) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_workout_ids');
  END IF;

  SELECT array_agg(id ORDER BY id) INTO v_ids FROM unnest(p_workout_ids) AS x(id);

  SELECT count(*) INTO v_owned FROM public.workouts
  WHERE id = ANY(v_ids) AND trainer_id = v_trainer;
  IF v_owned <> cardinality(v_ids) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'workout_not_found');
  END IF;

  SELECT count(*) INTO v_before FROM public.workouts
  WHERE id = ANY(v_ids) AND trainer_id = v_trainer AND reviewed_at IS NOT NULL;

  UPDATE public.workouts
     SET reviewed_by = v_trainer,
         reviewed_at = COALESCE(reviewed_at, v_now),
         trainer_comment = COALESCE(v_comment, trainer_comment)
   WHERE id = ANY(v_ids) AND trainer_id = v_trainer;

  RETURN jsonb_build_object('success', true,
    'reviewedCount', v_owned, 'alreadyReviewed', v_before,
    'workouts', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', w.id, 'performedOn', w.performed_on, 'kind', w.kind,
        'reviewedAt', w.reviewed_at, 'trainerComment', w.trainer_comment) ORDER BY w.performed_on), '[]'::jsonb)
      FROM public.workouts w WHERE w.id = ANY(v_ids) AND w.trainer_id = v_trainer));
END;
$$;
REVOKE ALL ON FUNCTION public.review_workouts(uuid[], text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_workouts(uuid[], text, uuid) TO authenticated;

-- ── 6. ack_risk_alert (강사) ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.ack_risk_alert(
  p_alert_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_alert public.risk_alerts%ROWTYPE;
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 300 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
  END IF;

  SELECT * INTO v_alert FROM public.risk_alerts
  WHERE id = p_alert_id AND trainer_id = v_trainer
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'alert_not_found');
  END IF;

  IF v_alert.acked_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'replayed', true,
      'alert', jsonb_build_object('id', v_alert.id, 'reason', v_alert.reason,
        'ackedAt', v_alert.acked_at, 'ackNote', v_alert.ack_note));
  END IF;

  UPDATE public.risk_alerts
     SET ack_trainer_id = v_trainer, acked_at = clock_timestamp(), ack_note = v_note
   WHERE id = v_alert.id
  RETURNING * INTO v_alert;

  RETURN jsonb_build_object('success', true, 'replayed', false,
    'alert', jsonb_build_object('id', v_alert.id, 'reason', v_alert.reason,
      'ackedAt', v_alert.acked_at, 'ackNote', v_alert.ack_note));
END;
$$;
REVOKE ALL ON FUNCTION public.ack_risk_alert(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ack_risk_alert(uuid, text) TO authenticated;

-- ── 7. 회원 몸 상태 (강사) ─────────────────────────────────────────────────
-- 같은 (회원, 부위, 좌우, 종류)의 미해결 행이 있으면 갱신한다. 없으면 새 seq 로 추가.
CREATE OR REPLACE FUNCTION public.upsert_member_condition(
  p_member_id uuid,
  p_body_part_id text,
  p_condition_kind text,
  p_severity text,
  p_side text DEFAULT NULL,
  p_started_on date DEFAULT NULL,
  p_condition_id uuid DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_condition public.member_conditions%ROWTYPE;
  v_side text := NULLIF(btrim(COALESCE(p_side, '')), '');
  v_started date := COALESCE(p_started_on, (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;
  IF p_side IS NOT NULL AND v_side IS NOT NULL AND v_side NOT IN ('L', 'R', 'B') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_side');
  END IF;
  IF p_condition_kind IS NULL OR p_condition_kind NOT IN ('pain', 'post_op', 'rom_limit', 'weakness') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_condition_kind');
  END IF;
  IF p_severity IS NULL OR p_severity NOT IN ('mild', 'moderate', 'severe') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_severity');
  END IF;
  IF p_body_part_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.body_parts bp WHERE bp.id = p_body_part_id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_body_part');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = p_member_id AND m.trainer_id = v_trainer) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'member_not_found');
  END IF;

  IF p_condition_id IS NOT NULL THEN
    SELECT * INTO v_condition FROM public.member_conditions
    WHERE id = p_condition_id AND member_id = p_member_id AND trainer_id = v_trainer
    FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
    END IF;
    IF v_condition.resolved_on IS NOT NULL THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_resolved');
    END IF;
    UPDATE public.member_conditions
       SET body_part_id = p_body_part_id, side = v_side, condition_kind = p_condition_kind,
           severity = p_severity, started_on = v_started, updated_at = clock_timestamp()
     WHERE id = v_condition.id
    RETURNING * INTO v_condition;
  ELSE
    SELECT * INTO v_condition FROM public.member_conditions
    WHERE member_id = p_member_id AND trainer_id = v_trainer
      AND body_part_id = p_body_part_id
      AND side IS NOT DISTINCT FROM v_side
      AND condition_kind = p_condition_kind
      AND resolved_on IS NULL
    ORDER BY seq DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      IF v_condition.severity = p_severity AND v_condition.started_on = v_started THEN
        RETURN jsonb_build_object('success', true, 'replayed', true, 'condition', to_jsonb(v_condition));
      END IF;
      UPDATE public.member_conditions
         SET severity = p_severity, started_on = v_started, updated_at = clock_timestamp()
       WHERE id = v_condition.id
      RETURNING * INTO v_condition;
    ELSE
      INSERT INTO public.member_conditions (
        trainer_id, member_id, seq, body_part_id, side, condition_kind, severity, started_on)
      VALUES (
        v_trainer, p_member_id,
        COALESCE((SELECT max(seq) + 1 FROM public.member_conditions
                  WHERE member_id = p_member_id AND trainer_id = v_trainer), 1),
        p_body_part_id, v_side, p_condition_kind, p_severity, v_started)
      RETURNING * INTO v_condition;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'replayed', false, 'condition', to_jsonb(v_condition));
END;
$$;
REVOKE ALL ON FUNCTION public.upsert_member_condition(uuid, text, text, text, text, date, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_member_condition(uuid, text, text, text, text, date, uuid, uuid) TO authenticated;

-- 해결은 삭제하지 않고 resolved_on 만 찍는다.
CREATE OR REPLACE FUNCTION public.resolve_member_condition(
  p_id uuid,
  p_resolved_on date DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_condition public.member_conditions%ROWTYPE;
  v_resolved date := COALESCE(p_resolved_on, (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT * INTO v_condition FROM public.member_conditions
  WHERE id = p_id AND trainer_id = v_trainer
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
  END IF;
  IF v_condition.resolved_on IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'condition', to_jsonb(v_condition));
  END IF;
  IF v_condition.started_on IS NOT NULL AND v_resolved < v_condition.started_on THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_resolved_on');
  END IF;

  UPDATE public.member_conditions
     SET resolved_on = v_resolved, updated_at = clock_timestamp()
   WHERE id = v_condition.id
  RETURNING * INTO v_condition;

  RETURN jsonb_build_object('success', true, 'replayed', false, 'condition', to_jsonb(v_condition));
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_member_condition(uuid, date, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_member_condition(uuid, date, uuid) TO authenticated;

-- ── 8. stop_plan_item (강사) — 과거 이행률 분모 보존 ───────────────────────
CREATE OR REPLACE FUNCTION public.stop_plan_item(
  p_homework_item_id uuid,
  p_stopped_on date DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_item public.homework_items%ROWTYPE;
  v_stopped date := COALESCE(p_stopped_on, (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date);
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT hi.* INTO v_item
  FROM public.homework_items hi
  JOIN public.homework h ON h.id = hi.homework_id
  WHERE hi.id = p_homework_item_id AND h.trainer_id = v_trainer
  FOR UPDATE OF hi;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'homework_item_not_found');
  END IF;
  IF v_item.stopped_on IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'replayed', true,
      'item', jsonb_build_object('id', v_item.id, 'homeworkId', v_item.homework_id,
        'exerciseId', v_item.exercise_id, 'startsOn', v_item.starts_on, 'stoppedOn', v_item.stopped_on));
  END IF;
  IF v_item.starts_on IS NOT NULL AND v_stopped < v_item.starts_on THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_stopped_on');
  END IF;

  UPDATE public.homework_items SET stopped_on = v_stopped
  WHERE id = v_item.id
  RETURNING * INTO v_item;

  RETURN jsonb_build_object('success', true, 'replayed', false,
    'item', jsonb_build_object('id', v_item.id, 'homeworkId', v_item.homework_id,
      'exerciseId', v_item.exercise_id, 'startsOn', v_item.starts_on, 'stoppedOn', v_item.stopped_on));
END;
$$;
REVOKE ALL ON FUNCTION public.stop_plan_item(uuid, date, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stop_plan_item(uuid, date, uuid) TO authenticated;

-- ── 9. get_member_renewal_metrics (강사, 그래프용) ─────────────────────────
-- 기간 기본값: 최근 4주(p_to = 오늘 KST, p_from = p_to - 27).
-- 주간 막대는 최근 8주(이번 주 포함). 값 정의는 계획서 §5-3.
CREATE OR REPLACE FUNCTION public.get_member_renewal_metrics(
  p_member_id uuid,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_to date;
  v_from date;
  v_w8 date;
  v_weeks integer;
  v_primary text;
  v_first numeric;
  v_latest numeric;
  v_change numeric;
  v_series jsonb;
  v_weekly jsonb;
  v_measures jsonb;
  v_planned4 integer := 0;
  v_done4 integer := 0;
  v_completed integer := 0;
  v_noshow integer := 0;
  v_reviewed integer := 0;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_member_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.members m WHERE m.id = p_member_id AND m.trainer_id = v_trainer
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'member_not_found');
  END IF;

  v_to := COALESCE(p_to, (now() AT TIME ZONE 'Asia/Seoul')::date);
  v_from := COALESCE(p_from, v_to - 27);
  IF v_from > v_to THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_range');
  END IF;

  -- 8주 창 시작과 기간 시작 중 이른 쪽의 월요일
  v_w8 := LEAST(
    v_to - ((extract(isodow FROM v_to)::integer) - 1) - 49,
    v_from - ((extract(isodow FROM v_from)::integer) - 1)
  );
  v_weeks := ((v_to - ((extract(isodow FROM v_to)::integer) - 1)) - v_w8) / 7;

  -- 통증 시계열·대표 부위·변화
  WITH pain AS (
    SELECT w.performed_on, wi.created_at, wi.id AS item_id,
           wi.pain_body_part_id AS bp, wi.pain_score AS score, w.kind
    FROM public.workout_items wi
    JOIN public.workouts w ON w.id = wi.workout_id
    JOIN public.homework h ON h.id = w.homework_id
    WHERE h.member_id = p_member_id AND h.trainer_id = v_trainer
      AND wi.pain_score IS NOT NULL
      AND w.performed_on BETWEEN v_from AND v_to
  ), primary_part AS (
    SELECT bp FROM pain GROUP BY bp ORDER BY count(*) DESC, bp NULLS LAST LIMIT 1
  ), chosen AS (
    SELECT p.*, row_number() OVER (ORDER BY p.performed_on, p.created_at, p.item_id) AS rn,
           row_number() OVER (ORDER BY p.performed_on DESC, p.created_at DESC, p.item_id DESC) AS rrn
    FROM pain p, primary_part pr
    WHERE p.bp IS NOT DISTINCT FROM pr.bp
  )
  SELECT (SELECT bp FROM primary_part),
         (SELECT score FROM chosen WHERE rn = 1),
         (SELECT score FROM chosen WHERE rrn = 1),
         (SELECT COALESCE(jsonb_agg(jsonb_build_object('date', performed_on, 'bodyPartId', bp,
                   'score', score, 'kind', kind) ORDER BY performed_on, created_at, item_id), '[]'::jsonb)
          FROM pain)
  INTO v_primary, v_first, v_latest, v_series;

  v_change := CASE WHEN v_first IS NULL OR v_first = 0 OR v_latest IS NULL THEN NULL
                   ELSE round((v_latest - v_first) / v_first, 3) END;

  -- 주간 이행률(최근 8주) + 4주 합계
  --  * 예정 날: 항목별 [max(시작일, 창 시작), min(중단일, 플랜 종료일, 오늘, 기간 끝)] 에서
  --    frequency_kind 로 센 날. 한 플랜의 하루 = 1회(동작별 중복 제거).
  --  * 주기 위상은 항목의 실제 시작일(ws0) 기준으로 센다(창을 자르는 것과 무관).
  WITH weeks AS (
    SELECT (v_w8 + (7 * g))::date AS week_start FROM generate_series(0, v_weeks) AS g
  ), item_windows AS (
    SELECT COALESCE(hi.frequency_kind, 'daily') AS fk,
           hi.per_week,
           COALESCE(hi.starts_on, (h.created_at AT TIME ZONE 'Asia/Seoul')::date) AS ws0,
           LEAST(COALESCE(hi.stopped_on, h.ends_on, v_to), v_to) AS we0
    FROM public.homework_items hi
    JOIN public.homework h ON h.id = hi.homework_id
    WHERE h.member_id = p_member_id AND h.trainer_id = v_trainer
  ), item_days AS (
    SELECT DISTINCT g.d::date AS d
    FROM item_windows iw
    CROSS JOIN LATERAL generate_series(GREATEST(iw.ws0, v_w8), iw.we0, interval '1 day') AS g(d)
    WHERE iw.we0 >= GREATEST(iw.ws0, v_w8)
      AND CASE iw.fk
            WHEN 'daily' THEN true
            WHEN 'every_other' THEN ((g.d::date - iw.ws0) % 2) = 0
            WHEN 'weekly_n' THEN ((g.d::date - iw.ws0) % 7) < COALESCE(iw.per_week, 3)
            ELSE true
          END
  ), done_days AS (
    SELECT DISTINCT w.performed_on AS d
    FROM public.workouts w
    JOIN public.homework h ON h.id = w.homework_id
    WHERE h.member_id = p_member_id AND h.trainer_id = v_trainer
      AND w.kind = 'home'
      AND w.performed_on BETWEEN v_w8 AND v_to
      AND EXISTS (SELECT 1 FROM public.workout_items wi WHERE wi.workout_id = w.id AND wi.completed)
  )
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object(
      'weekStart', wk.week_start,
      'done', (SELECT count(*) FROM done_days dd WHERE dd.d BETWEEN wk.week_start AND wk.week_start + 6),
      'planned', (SELECT count(*) FROM item_days id WHERE id.d BETWEEN wk.week_start AND wk.week_start + 6)
    ) ORDER BY wk.week_start), '[]'::jsonb),
    (SELECT count(*) FROM done_days dd WHERE dd.d BETWEEN v_from AND v_to),
    (SELECT count(*) FROM item_days id WHERE id.d BETWEEN v_from AND v_to)
  INTO v_weekly, v_done4, v_planned4
  FROM weeks wk;

  -- 출석률
  SELECT count(*) FILTER (WHERE l.status = 'completed'),
         count(*) FILTER (WHERE l.status = 'no_show')
  INTO v_completed, v_noshow
  FROM public.lessons l
  WHERE l.member_id = p_member_id AND l.trainer_id = v_trainer
    AND (l.starts_at AT TIME ZONE 'Asia/Seoul')::date BETWEEN v_from AND v_to;

  -- 원장 확인 수
  SELECT count(*) INTO v_reviewed
  FROM public.workouts w
  JOIN public.homework h ON h.id = w.homework_id
  WHERE h.member_id = p_member_id AND h.trainer_id = v_trainer
    AND w.reviewed_at IS NOT NULL
    AND w.performed_on BETWEEN v_from AND v_to;

  -- 측정 개선 (평가 동작)
  SELECT COALESCE(jsonb_agg(m.entry ORDER BY m.name, m.exercise_id), '[]'::jsonb)
  INTO v_measures
  FROM (
    SELECT ec.name, ec.id AS exercise_id,
           jsonb_build_object(
             'exerciseId', ec.id, 'name', ec.name, 'unit', ec.measure_unit,
             'betterDirection', ec.better_direction, 'target', NULL,
             'series', jsonb_agg(jsonb_build_object('date', w.performed_on, 'value', wi.measured_value)
                        ORDER BY w.performed_on, wi.created_at, wi.id)
           ) AS entry
    FROM public.workout_items wi
    JOIN public.workouts w ON w.id = wi.workout_id
    JOIN public.homework h ON h.id = w.homework_id
    JOIN public.exercise_catalog ec ON ec.id = wi.exercise_id
    WHERE h.member_id = p_member_id AND h.trainer_id = v_trainer
      AND ec.is_assessment
      AND wi.measured_value IS NOT NULL
      AND w.performed_on BETWEEN v_from AND v_to
    GROUP BY ec.id, ec.name, ec.measure_unit, ec.better_direction
  ) m;

  RETURN jsonb_build_object(
    'success', true,
    'period', jsonb_build_object('from', v_from, 'to', v_to),
    'pain', jsonb_build_object(
      'primaryBodyPartId', v_primary, 'first', v_first, 'latest', v_latest,
      'changeRate', v_change, 'series', COALESCE(v_series, '[]'::jsonb)),
    'adherence', jsonb_build_object(
      'last4Weeks', CASE WHEN v_planned4 > 0 THEN round(v_done4::numeric / v_planned4, 3) END,
      'done', v_done4, 'planned', v_planned4, 'weekly', COALESCE(v_weekly, '[]'::jsonb)),
    'attendance', jsonb_build_object(
      'rate', CASE WHEN (v_completed + v_noshow) > 0
                   THEN round(v_completed::numeric / (v_completed + v_noshow), 3) END,
      'completed', v_completed, 'noShow', v_noshow),
    'measures', v_measures,
    'reviewedCount', v_reviewed
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_member_renewal_metrics(uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_member_renewal_metrics(uuid, date, date) TO authenticated;

-- ── 10. 기존 경로 이중 기록 (트리거) ───────────────────────────────────────
-- submit_homework_feedback(_v2) 는 함수를 덮어쓰지 않는다. 성공한 제출의 실제 행
-- (homework_submissions / homework_item_results / homework_logs)에 트리거를 걸어
-- 같은 트랜잭션 안에서 workouts / workout_items 로 옮긴다. 예외는 삼켜서
-- 기존 회원 제출 계약(응답·원자성)을 깨지 않는다.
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
REVOKE ALL ON FUNCTION public.data_v2_mirror_submission() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.data_v2_mirror_item_result()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_exercise uuid;
  v_level smallint;
  v_submitted_at timestamptz;
  v_workout_id uuid;
BEGIN
  SELECT hi.exercise_id INTO v_exercise FROM public.homework_items hi WHERE hi.id = NEW.homework_item_id;
  IF v_exercise IS NULL THEN RETURN NEW; END IF;

  SELECT s.submitted_at,
         CASE WHEN s.snapshot->>'discomfort_level' ~ '^[0-9]{1,2}$'
              THEN (s.snapshot->>'discomfort_level')::smallint END
  INTO v_submitted_at, v_level
  FROM public.homework_submissions s WHERE s.id = NEW.submission_id;
  IF v_submitted_at IS NULL THEN RETURN NEW; END IF;
  IF v_level IS NOT NULL AND (v_level < 1 OR v_level > 10) THEN v_level := NULL; END IF;

  SELECT w.id INTO v_workout_id FROM public.workouts w
  WHERE w.homework_id = NEW.homework_id AND w.kind = 'home' AND w.request_id = NEW.submission_id;
  IF v_workout_id IS NULL THEN
    SELECT w.id INTO v_workout_id FROM public.workouts w
    WHERE w.homework_id = NEW.homework_id AND w.kind = 'home'
      AND w.performed_on = (v_submitted_at AT TIME ZONE 'Asia/Seoul')::date;
  END IF;
  IF v_workout_id IS NULL THEN RETURN NEW; END IF;

  BEGIN
    INSERT INTO public.workout_items (workout_id, exercise_id, completed, pain_score, created_at)
    VALUES (v_workout_id, v_exercise, NEW.completed, v_level, v_submitted_at)
    ON CONFLICT (workout_id, exercise_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_mirror_item_result() FROM PUBLIC, anon, authenticated;

-- 운동 중 '아파요'(report_homework_event, payload.source = 'live')만 반영한다.
-- 최종 제출의 pain 로그는 이미 discomfort_level 로 들어가므로 건드리지 않는다.
CREATE OR REPLACE FUNCTION public.data_v2_apply_live_pain()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workout_id uuid;
BEGIN
  IF COALESCE(NEW.payload->>'pain_level', '') !~ '^[0-9]{1,2}$' THEN
    RETURN NEW;
  END IF;
  BEGIN
    SELECT w.id INTO v_workout_id FROM public.workouts w
    WHERE w.homework_id = NEW.homework_id AND w.kind = 'home'
      AND w.performed_on = (NEW.created_at AT TIME ZONE 'Asia/Seoul')::date;
    IF v_workout_id IS NULL THEN RETURN NEW; END IF;

    UPDATE public.workouts SET feel = 'hurt' WHERE id = v_workout_id;
    UPDATE public.workout_items wi
       SET pain_score = COALESCE(wi.pain_score, (NEW.payload->>'pain_level')::smallint)
     WHERE wi.workout_id = v_workout_id
       AND (NEW.payload->>'pain_level')::smallint BETWEEN 0 AND 10;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_apply_live_pain() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v2_mirror_submission ON public.homework_submissions;
CREATE TRIGGER data_v2_mirror_submission
  AFTER INSERT ON public.homework_submissions
  FOR EACH ROW EXECUTE FUNCTION public.data_v2_mirror_submission();

DROP TRIGGER IF EXISTS data_v2_mirror_item_result ON public.homework_item_results;
CREATE TRIGGER data_v2_mirror_item_result
  AFTER INSERT ON public.homework_item_results
  FOR EACH ROW EXECUTE FUNCTION public.data_v2_mirror_item_result();

DROP TRIGGER IF EXISTS data_v2_apply_live_pain ON public.homework_logs;
CREATE TRIGGER data_v2_apply_live_pain
  AFTER INSERT ON public.homework_logs
  FOR EACH ROW
  WHEN (NEW.kind = 'pain' AND NEW.payload->>'source' = 'live')
  EXECUTE FUNCTION public.data_v2_apply_live_pain();
