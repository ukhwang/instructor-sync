-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 · 운동 루프 화면(3단계) — 회원 링크용 읽기 RPC
--
-- 목적
--  * 회원 링크(/h/[token])가 사전 체크 카드·동작별 완료 설문·원장 한마디를
--    그리려면 homework_items.exercise_id 같은 1단계에서 추가한 칸이 필요하다.
--    기존 open_homework / open_homework_checked 계약(시그니처·응답)은 바꾸지 않고
--    읽기 전용 함수 하나만 추가한다.
--  * 민감정보(member_conditions)와 다른 회원 데이터는 응답에 넣지 않는다.
--  * 토큰은 유효·미회수일 때만, 그 숙제의 범위에서만 읽는다.
--
-- 운영 Supabase 에는 적용하지 않는다. 로컬 PGlite 검증만 한다.
-- 롤백: supabase/migrations/rollback/20261209030000_data_v2_loop_ui.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.open_homework_loop(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_lesson public.lessons%ROWTYPE;
  v_has_lesson boolean := false;
  v_items jsonb;
  v_comment jsonb;
  v_next_lesson jsonb := NULL;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;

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

  -- 플랜 상세: 동작 → 카탈로그 매핑, 주기, 중단일, 측정 단위·평가 여부.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'homeworkItemId', hi.id,
           'exerciseId', hi.exercise_id,
           'name', hi.name,
           'orderIndex', hi.order_index,
           'frequencyKind', hi.frequency_kind,
           'perWeek', hi.per_week,
           'stoppedOn', hi.stopped_on,
           'measureUnit', ec.measure_unit,
           'isAssessment', COALESCE(ec.is_assessment, false)
         ) ORDER BY hi.order_index), '[]'::jsonb)
    INTO v_items
    FROM public.homework_items hi
    LEFT JOIN public.exercise_catalog ec ON ec.id = hi.exercise_id
   WHERE hi.homework_id = v_hw.id
     AND (hi.stopped_on IS NULL OR hi.stopped_on > v_today);

  -- 다음 예정 수업: 24시간 안에 시작하는 가장 가까운 수업만 노출한다.
  SELECT * INTO v_lesson FROM public.lessons
   WHERE member_id = v_hw.member_id
     AND trainer_id = v_hw.trainer_id
     AND status = 'scheduled'
     AND starts_at > clock_timestamp()
     AND starts_at <= clock_timestamp() + interval '24 hours'
   ORDER BY starts_at
   LIMIT 1;
  v_has_lesson := FOUND;

  IF v_has_lesson THEN
    v_next_lesson := jsonb_build_object(
      'id', v_lesson.id,
      'startsAt', v_lesson.starts_at,
      'precheck', CASE WHEN v_lesson.prechecked_at IS NULL THEN NULL ELSE jsonb_build_object(
        'condition', v_lesson.precheck_condition,
        'pain', v_lesson.precheck_pain,
        'at', v_lesson.prechecked_at) END);
  END IF;

  -- 원장 한마디: 이 플랜의 운동 줄에 원장이 남긴 가장 최근 한마디.
  SELECT jsonb_build_object('text', w.trainer_comment, 'at', w.reviewed_at, 'performedOn', w.performed_on)
    INTO v_comment
    FROM public.workouts w
   WHERE w.homework_id = v_hw.id
     AND w.trainer_comment IS NOT NULL
   ORDER BY w.reviewed_at DESC NULLS LAST, w.performed_on DESC
   LIMIT 1;

  RETURN jsonb_build_object(
    'success', true,
    'plan', jsonb_build_object(
      'id', v_hw.id,
      'planState', v_hw.plan_state,
      'endsOn', v_hw.ends_on,
      'items', v_items),
    'nextLesson', v_next_lesson,
    'trainerComment', v_comment,
    'recent', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'performedOn', w.performed_on,
               'feel', w.feel,
               'reviewed', w.reviewed_at IS NOT NULL) ORDER BY w.performed_on DESC), '[]'::jsonb)
        FROM public.workouts w
       WHERE w.homework_id = v_hw.id
         AND w.kind = 'home'
         AND w.performed_on >= v_today - 30)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.open_homework_loop(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_homework_loop(text) TO anon, authenticated;
