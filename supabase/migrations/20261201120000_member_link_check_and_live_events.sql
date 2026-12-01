-- ─────────────────────────────────────────────────────────────────────────────
-- 회원 링크 v2: 휴대폰 뒷자리 확인 + 운동 중 '아파요'·'질문' 즉시 기록
--
-- 추가만 한다(additive). 기존 open_homework / submit_homework_feedback(_v2) 의
-- 시그니처·응답·권한은 바꾸지 않는다. 새 앱 코드는 새 함수가 없으면 기존 함수로 돌아간다.
--
-- 불변조건
--  * 토큰 접근: 유효·미회수·미만료 토큰만 통과. 원문 토큰은 어디에도 저장·기록하지 않는다.
--  * 뒷자리 확인: 회원 연락처에 숫자가 4자리 이상 있을 때만 요구한다.
--    5번 틀리면 15분 잠근다(무차별 대입 방지). 통과하면 32바이트 무작위 확인증(pass)을 주고,
--    DB 에는 sha256 해시만 저장한다. 확인증은 숙제 링크 만료(최대 14일)까지만 유효하다.
--  * 즉시 기록: 확인을 통과한 링크만 쓸 수 있고, 숙제당 최대 30건, 메모 500자.
--    같은 request_id 재시도는 같은 결과를 돌려주고(멱등), 내용이 다르면 거절한다.
--  * 소유권: 기록은 토큰이 가리키는 숙제에만 붙는다. 다른 회원·강사 데이터에 접근하지 않는다.
--  * 응답에는 회원 이름과 숙제 내용, 그 회원 본인의 제출 일수 집계만 담는다.
--
-- 롤백: 파일 끝 ROLLBACK 블록 참고. 앱은 새 함수가 없으면 기존 흐름(확인 없이 열기)으로 돌아간다.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.homework_member_checks (
  homework_id     uuid PRIMARY KEY REFERENCES public.homework(id) ON DELETE CASCADE,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until    timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.homework_member_passes (
  pass_hash   text PRIMARY KEY CHECK (pass_hash ~ '^[0-9a-f]{64}$'),
  homework_id uuid NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  CONSTRAINT homework_member_passes_expiry_chk CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS homework_member_passes_homework_idx
  ON public.homework_member_passes (homework_id, expires_at);

CREATE TABLE IF NOT EXISTS public.homework_member_event_requests (
  homework_id     uuid NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  request_id      uuid NOT NULL,
  request_payload jsonb NOT NULL,
  response        jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (homework_id, request_id)
);

ALTER TABLE public.homework_member_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_member_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_member_event_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.homework_member_checks FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.homework_member_passes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.homework_member_event_requests FROM PUBLIC, anon, authenticated;

-- 연락처의 숫자 뒷자리 4개. 숫자가 4개보다 적으면 NULL(= 확인 생략).
CREATE OR REPLACE FUNCTION public.homework_member_phone_last4(p_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN length(regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g')) >= 4
      THEN right(regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g'), 4)
    ELSE NULL
  END
$$;
REVOKE ALL ON FUNCTION public.homework_member_phone_last4(text) FROM PUBLIC, anon, authenticated;

-- 확인증이 이 숙제에 유효한가 (내부용).
CREATE OR REPLACE FUNCTION public.homework_member_pass_valid(p_homework_id uuid, p_pass text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_pass IS NOT NULL
    AND p_pass ~ '^[0-9a-f]{64}$'
    AND EXISTS (
      SELECT 1 FROM public.homework_member_passes
      WHERE pass_hash = encode(extensions.digest(convert_to(p_pass, 'UTF8'), 'sha256'), 'hex')
        AND homework_id = p_homework_id
        AND expires_at > clock_timestamp()
    )
$$;
REVOKE ALL ON FUNCTION public.homework_member_pass_valid(uuid, text) FROM PUBLIC, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) 휴대폰 뒷자리 확인
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_homework_member_phone(p_token text, p_last4 text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_expected text;
  v_check public.homework_member_checks%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_pass text;
  v_expires timestamptz;
BEGIN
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
  IF p_last4 IS NULL OR p_last4 !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_input');
  END IF;

  SELECT public.homework_member_phone_last4(m.phone) INTO v_expected
  FROM public.members m WHERE m.id = v_hw.member_id;

  -- 시도 기록 행을 잠가 동시 시도를 줄 세운다.
  INSERT INTO public.homework_member_checks(homework_id) VALUES (v_hw.id)
  ON CONFLICT (homework_id) DO NOTHING;
  SELECT * INTO v_check FROM public.homework_member_checks WHERE homework_id = v_hw.id FOR UPDATE;

  IF v_check.locked_until IS NOT NULL AND v_check.locked_until > v_now THEN
    RETURN jsonb_build_object('success', false, 'reason', 'locked',
      'retry_after_seconds', ceil(extract(epoch FROM v_check.locked_until - v_now))::integer);
  END IF;

  IF v_expected IS NOT NULL AND v_expected <> p_last4 THEN
    IF v_check.failed_attempts + 1 >= 5 THEN
      UPDATE public.homework_member_checks
      SET failed_attempts = 0, locked_until = v_now + interval '15 minutes', updated_at = v_now
      WHERE homework_id = v_hw.id;
      RETURN jsonb_build_object('success', false, 'reason', 'locked', 'retry_after_seconds', 900);
    END IF;
    UPDATE public.homework_member_checks
    SET failed_attempts = v_check.failed_attempts + 1, locked_until = NULL, updated_at = v_now
    WHERE homework_id = v_hw.id;
    RETURN jsonb_build_object('success', false, 'reason', 'mismatch',
      'remaining_attempts', 5 - (v_check.failed_attempts + 1));
  END IF;

  UPDATE public.homework_member_checks
  SET failed_attempts = 0, locked_until = NULL, updated_at = v_now
  WHERE homework_id = v_hw.id;

  DELETE FROM public.homework_member_passes
  WHERE homework_id = v_hw.id AND expires_at <= v_now;

  v_pass := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := LEAST(v_hw.token_expires_at, v_now + interval '14 days');
  INSERT INTO public.homework_member_passes(pass_hash, homework_id, created_at, expires_at)
  VALUES (encode(extensions.digest(convert_to(v_pass, 'UTF8'), 'sha256'), 'hex'), v_hw.id, v_now, v_expires);

  RETURN jsonb_build_object('success', true, 'pass', v_pass, 'expires_at', v_expires);
END;
$$;
REVOKE ALL ON FUNCTION public.verify_homework_member_phone(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_homework_member_phone(text, text) TO anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) 확인을 거친 링크 열기
--    확인이 필요한데 확인증이 없으면 숙제 내용 없이 회원 이름만 돌려준다.
--    통과하면 기존 open_homework 응답 + 회원 본인의 제출 일수 집계(progress)를 돌려준다.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.open_homework_checked(p_token text, p_pass text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_member_name text;
  v_phone text;
  v_result jsonb;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_week_start date;
  v_days date[];
  v_streak integer := 0;
  v_cursor date;
  v_week_count integer := 0;
BEGIN
  SELECT * INTO v_hw FROM public.homework WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked');
  END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'expired');
  END IF;

  SELECT m.name, m.phone INTO v_member_name, v_phone
  FROM public.members m WHERE m.id = v_hw.member_id;

  IF public.homework_member_phone_last4(v_phone) IS NOT NULL
    AND NOT public.homework_member_pass_valid(v_hw.id, p_pass) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'phone_check_required',
      'member', jsonb_build_object('name', v_member_name));
  END IF;

  v_result := public.open_homework(p_token);
  IF COALESCE((v_result ->> 'success')::boolean, false) IS NOT TRUE THEN
    RETURN v_result;
  END IF;

  -- 회원 본인의 제출 일수(KST): 연속 일수·이번 주 횟수
  SELECT COALESCE(array_agg(d ORDER BY d DESC), '{}'::date[]) INTO v_days
  FROM (
    SELECT DISTINCT (s.submitted_at AT TIME ZONE 'Asia/Seoul')::date AS d
    FROM public.homework_submissions s
    JOIN public.homework h ON h.id = s.homework_id
    WHERE h.member_id = v_hw.member_id AND h.trainer_id = v_hw.trainer_id
  ) AS days;

  IF cardinality(v_days) > 0 AND v_days[1] >= v_today - 1 THEN
    v_cursor := v_days[1];
    FOR i IN 1 .. cardinality(v_days) LOOP
      EXIT WHEN v_days[i] <> v_cursor;
      v_streak := v_streak + 1;
      v_cursor := v_cursor - 1;
    END LOOP;
  END IF;

  v_week_start := v_today - ((extract(isodow FROM v_today)::integer) - 1);
  SELECT count(*)::integer INTO v_week_count FROM unnest(v_days) AS x(d) WHERE x.d >= v_week_start;

  RETURN v_result || jsonb_build_object('progress', jsonb_build_object(
    'streak_days', v_streak,
    'last_day', CASE WHEN cardinality(v_days) > 0 THEN v_days[1] ELSE NULL END,
    'week_count', v_week_count,
    'today', v_today
  ));
END;
$$;
REVOKE ALL ON FUNCTION public.open_homework_checked(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_homework_checked(text, text) TO anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) 운동 중 즉시 기록: '아파요'(pain) · '질문 있어요'(question)
--    homework_logs 에 바로 쌓아 원장 화면(수업 준비·오늘 타임라인)에 즉시 보이게 한다.
--    최종 제출(submit_homework_feedback_v2)과는 별개이며 그 계약을 바꾸지 않는다.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.report_homework_event(
  p_token text,
  p_pass text,
  p_kind text,
  p_pain_areas text[],
  p_pain_level integer,
  p_note text,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_phone text;
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_areas text[];
  v_payload jsonb;
  v_existing public.homework_member_event_requests%ROWTYPE;
  v_log_id uuid;
  v_created timestamptz;
  v_response jsonb;
BEGIN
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

  SELECT m.phone INTO v_phone FROM public.members m WHERE m.id = v_hw.member_id;
  IF public.homework_member_phone_last4(v_phone) IS NOT NULL
    AND NOT public.homework_member_pass_valid(v_hw.id, p_pass) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'phone_check_required');
  END IF;

  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('pain', 'question') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_kind');
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
  END IF;

  IF p_kind = 'pain' THEN
    IF p_pain_areas IS NULL OR cardinality(p_pain_areas) NOT BETWEEN 1 AND 8
      OR COALESCE(array_ndims(p_pain_areas), 1) <> 1
      OR EXISTS (SELECT 1 FROM unnest(p_pain_areas) AS a(v)
                 WHERE a.v IS NULL OR char_length(btrim(a.v)) NOT BETWEEN 1 AND 10) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'invalid_pain_areas');
    END IF;
    IF p_pain_level IS NULL OR p_pain_level NOT BETWEEN 1 AND 10 THEN
      RETURN jsonb_build_object('success', false, 'reason', 'invalid_pain_level');
    END IF;
    SELECT array_agg(DISTINCT btrim(a.v) ORDER BY btrim(a.v)) INTO v_areas FROM unnest(p_pain_areas) AS a(v);
  ELSE
    IF v_note IS NULL THEN
      RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
    END IF;
  END IF;

  v_payload := jsonb_build_object('kind', p_kind, 'pain_areas', to_jsonb(v_areas),
    'pain_level', CASE WHEN p_kind = 'pain' THEN p_pain_level END, 'note', v_note);

  SELECT * INTO v_existing FROM public.homework_member_event_requests
  WHERE homework_id = v_hw.id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
    END IF;
    RETURN v_existing.response;
  END IF;

  IF (SELECT count(*) FROM public.homework_member_event_requests WHERE homework_id = v_hw.id) >= 30 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'too_many_events');
  END IF;

  v_created := clock_timestamp();
  IF p_kind = 'pain' THEN
    INSERT INTO public.homework_logs(homework_id, kind, payload, created_at)
    VALUES (v_hw.id, 'pain', jsonb_strip_nulls(jsonb_build_object(
      'pain_area', array_to_string(v_areas, ', '),
      'pain_areas', to_jsonb(v_areas),
      'pain_level', p_pain_level,
      'note', v_note,
      'source', 'live')), v_created)
    RETURNING id INTO v_log_id;
  ELSE
    INSERT INTO public.homework_logs(homework_id, kind, payload, created_at)
    VALUES (v_hw.id, 'note', jsonb_build_object('note', v_note, 'question', true, 'source', 'live'), v_created)
    RETURNING id INTO v_log_id;
  END IF;

  v_response := jsonb_build_object('success', true, 'log_id', v_log_id, 'kind', p_kind, 'created_at', v_created);
  INSERT INTO public.homework_member_event_requests(homework_id, request_id, request_payload, response)
  VALUES (v_hw.id, p_request_id, v_payload, v_response);
  RETURN v_response;
END;
$$;
REVOKE ALL ON FUNCTION public.report_homework_event(text, text, text, text[], integer, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_homework_event(text, text, text, text[], integer, text, uuid)
  TO anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- ROLLBACK (앱은 새 함수가 없으면 기존 흐름으로 돌아간다):
--   REVOKE EXECUTE ON FUNCTION public.verify_homework_member_phone(text, text),
--     public.open_homework_checked(text, text),
--     public.report_homework_event(text, text, text, text[], integer, text, uuid) FROM anon, authenticated;
--   -- 데이터 폐기 허용 시:
--   DROP FUNCTION IF EXISTS public.report_homework_event(text, text, text, text[], integer, text, uuid);
--   DROP FUNCTION IF EXISTS public.open_homework_checked(text, text);
--   DROP FUNCTION IF EXISTS public.verify_homework_member_phone(text, text);
--   DROP FUNCTION IF EXISTS public.homework_member_pass_valid(uuid, text);
--   DROP FUNCTION IF EXISTS public.homework_member_phone_last4(text);
--   DROP TABLE IF EXISTS public.homework_member_event_requests;
--   DROP TABLE IF EXISTS public.homework_member_passes;
--   DROP TABLE IF EXISTS public.homework_member_checks;
--   -- 즉시 기록으로 쌓인 homework_logs(payload.source = 'live')는 원장 기록이므로 남겨 둔다.
-- ─────────────────────────────────────────────────────────────────────────────
