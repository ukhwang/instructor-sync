-- 롤백: 동의 검사를 뗀다. 받은 동의 기록(member_consents)은 증빙이라 지우지 않는다.
GRANT EXECUTE ON FUNCTION public.report_homework_event(text, text, text, text[], integer, text, uuid) TO anon, authenticated;
DROP FUNCTION IF EXISTS public.report_homework_event_checked(text, text, text, text[], integer, text, uuid);
CREATE OR REPLACE FUNCTION public.save_lesson_precheck_checked(
  p_token text, p_pass text, p_condition text, p_pain integer, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.save_lesson_precheck(p_token, p_condition, p_pain, p_request_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.submit_workout_checked(
  p_token text, p_pass text, p_performed_on date, p_items jsonb, p_feel text, p_note text, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.submit_workout(p_token, p_performed_on, p_items, p_feel, p_note, p_request_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.submit_homework_feedback_checked(
  p_token text, p_pass text, p_completed_item_ids uuid[], p_discomfort_level integer, p_note text, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.submit_homework_feedback_v2(p_token, p_completed_item_ids, p_discomfort_level, p_note, p_request_id);
END;
$$;
DROP FUNCTION IF EXISTS public.record_member_consent(text, text, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.get_member_consent(text, text);
DROP FUNCTION IF EXISTS public.member_link_write_reject_reason(text, text);
DROP FUNCTION IF EXISTS public.member_link_has_consent(text);
DROP FUNCTION IF EXISTS public.member_consent_version();
