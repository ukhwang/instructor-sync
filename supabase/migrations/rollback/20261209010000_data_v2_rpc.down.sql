-- ─────────────────────────────────────────────────────────────────────────────
-- 20261209010000_data_v2_rpc.sql + 20261209020000_data_v2_backfill.sql 롤백
--
-- 기존 RPC 함수는 이 마이그레이션에서 한 글자도 바꾸지 않았으므로 복원할 함수 본문이 없다.
-- (이중 기록은 트리거로만 붙였다.) 그래서 이 스크립트가 하는 일은
--   1) 이중 기록 트리거 제거  2) 신규 함수 제거  3) 내부 멱등 원장 제거  뿐이다.
-- 기존 homework / homework_items / lessons / exercise_catalog 칸은 확장 롤백 파일이 되돌린다.
--
-- 주의: 신규 테이블(workouts 등)을 DROP 하는 expand 롤백보다 먼저 실행한다.
-- ─────────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS data_v2_apply_live_pain ON public.homework_logs;
DROP TRIGGER IF EXISTS data_v2_mirror_item_result ON public.homework_item_results;
DROP TRIGGER IF EXISTS data_v2_mirror_submission ON public.homework_submissions;

DROP FUNCTION IF EXISTS public.data_v2_apply_live_pain();
DROP FUNCTION IF EXISTS public.data_v2_mirror_item_result();
DROP FUNCTION IF EXISTS public.data_v2_mirror_submission();

DROP FUNCTION IF EXISTS public.data_v2_backfill_check();

DROP FUNCTION IF EXISTS public.get_member_renewal_metrics(uuid, date, date);
DROP FUNCTION IF EXISTS public.stop_plan_item(uuid, date, uuid);
DROP FUNCTION IF EXISTS public.resolve_member_condition(uuid, date, uuid);
DROP FUNCTION IF EXISTS public.upsert_member_condition(uuid, text, text, text, text, date, uuid, uuid);
DROP FUNCTION IF EXISTS public.ack_risk_alert(uuid, text);
DROP FUNCTION IF EXISTS public.review_workouts(uuid[], text, uuid);
DROP FUNCTION IF EXISTS public.complete_lesson_with_plan(uuid, jsonb, jsonb, uuid);
DROP FUNCTION IF EXISTS public.submit_workout(text, date, jsonb, text, text, uuid);
DROP FUNCTION IF EXISTS public.save_lesson_precheck(text, text, integer, uuid);
DROP FUNCTION IF EXISTS public.data_v2_plan_request_id(uuid);
DROP FUNCTION IF EXISTS public.data_v2_raise_risk_alerts(uuid);

DROP TABLE IF EXISTS public.workout_requests;
DROP TABLE IF EXISTS public.lesson_completion_requests;
