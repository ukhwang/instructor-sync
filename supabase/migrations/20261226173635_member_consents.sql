-- 회원 건강정보(통증 부위·정도·운동 후 느낌·메모) 수집·이용 동의 기록.
--
-- · 회원은 계정이 없고 숙제 링크(토큰)로만 접근한다. 동의 기록은 토큰이 가리키는 "회원" 단위로 남긴다.
--   (숙제를 새로 받을 때마다 다시 묻지 않고, 동의서 버전이 바뀌면 다시 묻는다.)
-- · 철회는 행을 지우지 않고 withdrawn_at 을 채운다. 동의 이력(언제 어떤 버전에 동의/철회)은 보존한다.
-- · 클라이언트는 테이블에 직접 쓸 수 없다. 익명 허용 RPC 두 개만 사용한다.
-- · IP·기기 정보는 저장하지 않는다 (최소 수집).
-- 운영 DB 적용됨 (2026-12-26, 버전 20261226173635). 적용 직후 RLS·권한·가짜 토큰 응답을 읽기 전용으로 확인.

CREATE TABLE public.member_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL,
  trainer_id UUID NOT NULL,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('health_data')),
  policy_version TEXT NOT NULL CHECK (char_length(policy_version) BETWEEN 1 AND 64),
  agreed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ,
  CHECK (withdrawn_at IS NULL OR withdrawn_at >= agreed_at),
  -- 회원이 속한 강사와 일치하는 행만 존재할 수 있다 (교차 강사 참조 방지)
  CONSTRAINT member_consents_member_trainer_fkey
    FOREIGN KEY (member_id, trainer_id) REFERENCES public.members(id, trainer_id) ON DELETE CASCADE
);

-- 같은 회원·유형·버전의 "유효한" 동의는 하나만 → 재시도/중복 탭이 중복 기록을 만들지 않는다.
CREATE UNIQUE INDEX member_consents_active_key
  ON public.member_consents(member_id, consent_type, policy_version)
  WHERE withdrawn_at IS NULL;
CREATE INDEX member_consents_trainer_idx ON public.member_consents(trainer_id, member_id);

ALTER TABLE public.member_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trainers can view own members consents" ON public.member_consents
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));
REVOKE ALL ON public.member_consents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.member_consents TO authenticated;

-- 토큰 → 회원. 유효하지 않으면 사유를 돌려준다 (open_homework 와 같은 판정).
CREATE FUNCTION public.get_member_consent(p_token TEXT, p_policy_version TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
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
  RETURN jsonb_build_object('success', true, 'agreed', EXISTS (
    SELECT 1 FROM public.member_consents c
    WHERE c.member_id = v_hw.member_id AND c.consent_type = 'health_data'
      AND c.policy_version = p_policy_version AND c.withdrawn_at IS NULL
  ));
END;
$$;

-- 동의(p_agreed = true) 또는 철회(false). 같은 요청을 몇 번 보내도 결과가 같다.
CREATE FUNCTION public.set_member_consent(p_token TEXT, p_policy_version TEXT, p_agreed BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
BEGIN
  IF p_policy_version IS NULL OR char_length(btrim(p_policy_version)) NOT BETWEEN 1 AND 64 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_policy_version');
  END IF;
  IF p_agreed IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_agreed');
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

  IF p_agreed THEN
    INSERT INTO public.member_consents(member_id, trainer_id, consent_type, policy_version)
    VALUES (v_hw.member_id, v_hw.trainer_id, 'health_data', btrim(p_policy_version))
    ON CONFLICT (member_id, consent_type, policy_version) WHERE withdrawn_at IS NULL DO NOTHING;
  ELSE
    -- 버전과 무관하게 이 회원의 유효한 건강정보 동의를 모두 철회한다.
    UPDATE public.member_consents SET withdrawn_at = clock_timestamp()
    WHERE member_id = v_hw.member_id AND consent_type = 'health_data' AND withdrawn_at IS NULL;
  END IF;
  RETURN jsonb_build_object('success', true, 'agreed', p_agreed);
END;
$$;

REVOKE ALL ON FUNCTION public.get_member_consent(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_member_consent(text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_member_consent(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_consent(text, text, boolean) TO anon, authenticated;

-- Rollback (동의 이력은 법적 근거 자료이므로 삭제 전 반드시 백업):
--   DROP FUNCTION public.set_member_consent(text, text, boolean);
--   DROP FUNCTION public.get_member_consent(text, text);
--   DROP TABLE public.member_consents;
