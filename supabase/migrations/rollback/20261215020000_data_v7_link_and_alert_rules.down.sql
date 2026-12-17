-- 20261215020000_data_v7_link_and_alert_rules 되돌리기.
-- 늘어난 링크 만료 시각은 그대로 남는다 (값을 되돌릴 기록이 없음). 필요하면 원장이 링크를 회수한다.
-- rules.down · expand.down 보다 먼저 실행한다.

DROP TRIGGER IF EXISTS data_v7_mark_corrected_alerts ON public.workout_items;
DROP FUNCTION IF EXISTS public.data_v7_mark_corrected_alerts();
ALTER TABLE public.risk_alerts DROP COLUMN IF EXISTS corrected_at;

DROP TRIGGER IF EXISTS data_v7_link_follows_plan ON public.homework;
DROP FUNCTION IF EXISTS public.data_v7_link_follows_plan();
