-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v7 3단계 — 흐름 시뮬레이션에서 나온 제품 판단 2건
--
--  1. 숙제 링크는 플랜을 따라간다.
--     시뮬레이션에서 기록 시도의 18%가 "플랜은 진행 중인데 21일 링크가 먼저 만료"로 막혔다.
--     → 진행 중 플랜의 링크는 만든 날부터 최소 180일 유효.
--       플랜이 끝나면 링크는 종료일 + 7일(서울 기준 그날 끝)까지만 열린다.
--       (종료일 다음 날부터의 기록은 submit_workout 이 plan_ended 로 막고, 7일은 보기 · 늦은 기록용)
--     회수(revoked_at)된 링크는 건드리지 않는다. 앱 · RPC 는 그대로, homework 트리거로만 맞춘다.
--  2. 정정된 기록의 위험 알림은 지우지 않고 "정정됨"으로 표시한다.
--     회원이 통증 · 저림을 고쳐 다시 보내면 이미 생긴 알림의 조건이 더는 맞지 않을 수 있다.
--     안전을 위해 알림은 남기고 risk_alerts.corrected_at 에 정정 시각을 남긴다. 다시 조건이 맞으면 비운다.
--
-- 롤백: supabase/migrations/rollback/20261215020000_data_v7_link_and_alert_rules.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. 링크 유효 기간 = 플랜 기간 ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.data_v7_link_follows_plan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.revoked_at IS NOT NULL OR NEW.token_expires_at IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.plan_state = 'active' THEN
    NEW.token_expires_at := GREATEST(NEW.token_expires_at, NEW.created_at + interval '180 days');
  ELSIF NEW.plan_state = 'ended' AND NEW.ends_on IS NOT NULL THEN
    NEW.token_expires_at := LEAST(NEW.token_expires_at,
      ((NEW.ends_on + 8)::timestamp AT TIME ZONE 'Asia/Seoul'));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_link_follows_plan() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_link_follows_plan ON public.homework;
CREATE TRIGGER data_v7_link_follows_plan
  BEFORE INSERT OR UPDATE OF plan_state, ends_on, token_expires_at, revoked_at ON public.homework
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_link_follows_plan();

-- 지금 있는 플랜에도 적용 (값이 바뀌는 행만)
UPDATE public.homework h
   SET token_expires_at = h.token_expires_at
 WHERE h.revoked_at IS NULL
   AND h.token_expires_at IS NOT NULL
   AND ((h.plan_state = 'active' AND h.token_expires_at < h.created_at + interval '180 days')
     OR (h.plan_state = 'ended' AND h.ends_on IS NOT NULL
         AND h.token_expires_at > ((h.ends_on + 8)::timestamp AT TIME ZONE 'Asia/Seoul')));

-- ── 2. 정정된 기록의 알림 표시 ──────────────────────────────────────────────
ALTER TABLE public.risk_alerts ADD COLUMN IF NOT EXISTS corrected_at timestamptz;

CREATE OR REPLACE FUNCTION public.data_v7_mark_corrected_alerts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.risk_alerts r
     SET corrected_at = CASE
           WHEN (r.reason = 'pain_high' AND COALESCE(NEW.pain_score, 0) >= 7)
             OR (r.reason = 'pain_jump' AND COALESCE(NEW.pain_score, 0) >= 5)
             OR (r.reason = 'numbness' AND NEW.numbness)
           THEN NULL
           ELSE COALESCE(r.corrected_at, clock_timestamp())
         END
   WHERE r.workout_item_id = NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_mark_corrected_alerts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_mark_corrected_alerts ON public.workout_items;
CREATE TRIGGER data_v7_mark_corrected_alerts
  AFTER UPDATE OF pain_score, numbness ON public.workout_items
  FOR EACH ROW
  WHEN (OLD.pain_score IS DISTINCT FROM NEW.pain_score OR OLD.numbness IS DISTINCT FROM NEW.numbness)
  EXECUTE FUNCTION public.data_v7_mark_corrected_alerts();

-- 지금까지 정정된 기록의 알림도 표시
UPDATE public.risk_alerts r
   SET corrected_at = clock_timestamp()
  FROM public.workout_items wi
 WHERE wi.id = r.workout_item_id
   AND r.corrected_at IS NULL
   AND ((r.reason = 'pain_high' AND COALESCE(wi.pain_score, 0) < 7)
     OR (r.reason = 'pain_jump' AND COALESCE(wi.pain_score, 0) < 5)
     OR (r.reason = 'numbness' AND NOT wi.numbness));
