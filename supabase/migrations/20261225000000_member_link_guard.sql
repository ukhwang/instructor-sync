-- 회원 링크 우회 차단: 휴대폰 뒷자리 확인증(pass) 없이는 숙제 조회·기록 제출을 할 수 없다.
--
-- 문제: 화면은 확인증을 요구하지만, 토큰만 아는 사람이 옛 RPC 를 직접 부르면
--       이름·숙제·통증 기록을 보고 기록을 덮어쓸 수 있었다.
-- 방법: 확인증을 검사하는 입구 함수 4개를 만들고, 옛 함수의 외부 실행 권한을 회수한다.
--       옛 함수 본문은 그대로 두고 입구 함수(SECURITY DEFINER)만 부른다.
-- 순서: 새 함수가 없으면 옛 함수로 돌아가는 앱을 먼저 배포한 뒤 적용한다.
-- 롤백: rollback/20261225000000_member_link_guard.down.sql

-- 통과하면 NULL, 막히면 거절 사유. 토큰·회수·만료 판정은 기존 함수와 같다.
CREATE OR REPLACE FUNCTION public.member_link_reject_reason(p_token text, p_pass text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_phone text;
BEGIN
  SELECT * INTO v_hw FROM public.homework WHERE token = p_token;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN RETURN 'revoked'; END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN RETURN 'expired'; END IF;
  SELECT m.phone INTO v_phone FROM public.members m WHERE m.id = v_hw.member_id;
  IF public.homework_member_phone_last4(v_phone) IS NOT NULL
     AND NOT public.homework_member_pass_valid(v_hw.id, p_pass) THEN
    RETURN 'phone_check_required';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.member_link_reject_reason(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.open_homework_loop_checked(p_token text, p_pass text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_reason text := public.member_link_reject_reason(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'reason', v_reason); END IF;
  RETURN public.open_homework_loop(p_token);
END;
$$;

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

REVOKE ALL ON FUNCTION public.open_homework_loop_checked(text, text),
  public.save_lesson_precheck_checked(text, text, text, integer, uuid),
  public.submit_workout_checked(text, text, date, jsonb, text, text, uuid),
  public.submit_homework_feedback_checked(text, text, uuid[], integer, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_homework_loop_checked(text, text),
  public.save_lesson_precheck_checked(text, text, text, integer, uuid),
  public.submit_workout_checked(text, text, date, jsonb, text, text, uuid),
  public.submit_homework_feedback_checked(text, text, uuid[], integer, text, uuid) TO anon, authenticated;

-- 토큰만으로 부를 수 있던 옛 입구를 닫는다.
REVOKE ALL ON FUNCTION public.open_homework(text),
  public.open_homework_loop(text),
  public.save_lesson_precheck(text, text, integer, uuid),
  public.submit_workout(text, date, jsonb, text, text, uuid),
  public.submit_homework_feedback(text, text, integer, text),
  public.submit_homework_feedback_v2(text, uuid[], integer, text, uuid) FROM PUBLIC, anon, authenticated;
