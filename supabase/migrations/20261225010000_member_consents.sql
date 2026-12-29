-- 회원 동의: 개인정보와 건강정보(민감정보)를 따로 받고, 동의 전에는 어떤 기록도 저장하지 않는다.
--
-- 적용 전 조건: 운영자 정보(NEXT_PUBLIC_OPERATOR_*)와 문구 확인이 끝나야 한다.
-- 선행: 20261225000000_member_link_guard.sql, 동의 화면이 있는 앱 배포.
-- 롤백: rollback/20261225010000_member_consents.down.sql (받은 동의 기록은 남긴다)

CREATE TABLE IF NOT EXISTS public.member_consents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id   uuid NOT NULL,
  trainer_id  uuid NOT NULL,
  version     text NOT NULL CHECK (version ~ '^\d{4}-\d{2}-\d{2}$'),
  privacy     boolean NOT NULL CHECK (privacy),
  health      boolean NOT NULL CHECK (health),
  agreed_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_consents_version_key UNIQUE (member_id, version),
  CONSTRAINT member_consents_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS member_consents_owner_idx ON public.member_consents (member_id, trainer_id);
CREATE INDEX IF NOT EXISTS member_consents_trainer_idx ON public.member_consents (trainer_id);
ALTER TABLE public.member_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.member_consents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.member_consents TO authenticated;
DROP POLICY IF EXISTS "Trainers can view own member consents" ON public.member_consents;
CREATE POLICY "Trainers can view own member consents" ON public.member_consents
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- 지금 받아야 하는 동의 버전. lib/legal.ts 의 LEGAL_VERSION 과 같아야 한다.
CREATE OR REPLACE FUNCTION public.member_consent_version()
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT '2026-12-25'::text $$;
REVOKE ALL ON FUNCTION public.member_consent_version() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_link_has_consent(p_token text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.homework h JOIN public.member_consents c ON c.member_id = h.member_id
    WHERE h.token = p_token AND c.version = public.member_consent_version())
$$;
REVOKE ALL ON FUNCTION public.member_link_has_consent(text) FROM PUBLIC, anon, authenticated;

-- 쓰기 입구 공용 판정: 링크 → 휴대폰 확인 → 동의
CREATE OR REPLACE FUNCTION public.member_link_write_reject_reason(p_token text, p_pass text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN v_reason; END IF;
  IF NOT public.member_link_has_consent(p_token) THEN RETURN 'consent_required'; END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.member_link_write_reject_reason(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_member_consent(p_token text, p_pass text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN jsonb_build_object('success', true, 'agreed', public.member_link_has_consent(p_token),
    'version', public.member_consent_version());
END;
$$;

CREATE OR REPLACE FUNCTION public.record_member_consent(
  p_token text, p_pass text, p_version text, p_privacy boolean, p_health boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  IF p_version IS DISTINCT FROM public.member_consent_version() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'consent_version_mismatch');
  END IF;
  IF p_privacy IS NOT TRUE OR p_health IS NOT TRUE THEN
    RETURN jsonb_build_object('success', false, 'reason', 'consent_incomplete');
  END IF;
  INSERT INTO public.member_consents(member_id, trainer_id, version, privacy, health)
  SELECT h.member_id, h.trainer_id, p_version, true, true FROM public.homework h WHERE h.token = p_token
  ON CONFLICT (member_id, version) DO NOTHING;
  RETURN jsonb_build_object('success', true, 'agreed', true, 'version', p_version);
END;
$$;
REVOKE ALL ON FUNCTION public.get_member_consent(text, text),
  public.record_member_consent(text, text, text, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_member_consent(text, text),
  public.record_member_consent(text, text, text, boolean, boolean) TO anon, authenticated;

-- 쓰기 입구에 동의 검사를 더한다 (이름·인자·응답은 그대로).
CREATE OR REPLACE FUNCTION public.save_lesson_precheck_checked(
  p_token text, p_pass text, p_condition text, p_pain integer, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_write_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.save_lesson_precheck(p_token, p_condition, p_pain, p_request_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.submit_workout_checked(
  p_token text, p_pass text, p_performed_on date, p_items jsonb, p_feel text, p_note text, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_write_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.submit_workout(p_token, p_performed_on, p_items, p_feel, p_note, p_request_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.submit_homework_feedback_checked(
  p_token text, p_pass text, p_completed_item_ids uuid[], p_discomfort_level integer, p_note text, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_write_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.submit_homework_feedback_v2(p_token, p_completed_item_ids, p_discomfort_level, p_note, p_request_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.report_homework_event_checked(
  p_token text, p_pass text, p_kind text, p_pain_areas text[], p_pain_level integer, p_note text, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_write_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.report_homework_event(p_token, p_pass, p_kind, p_pain_areas, p_pain_level, p_note, p_request_id);
END;
$$;
REVOKE ALL ON FUNCTION public.report_homework_event_checked(text, text, text, text[], integer, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_homework_event_checked(text, text, text, text[], integer, text, uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.report_homework_event(text, text, text, text[], integer, text, uuid) FROM PUBLIC, anon, authenticated;
