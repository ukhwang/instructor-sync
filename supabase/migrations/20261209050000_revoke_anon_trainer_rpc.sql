-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 · 원장 전용 RPC 의 anon 실행 권한 회수
--
-- 배경: 20261209010000_data_v2_rpc.sql 은 아래 7개 함수를 authenticated 에만 GRANT 하고
--       PUBLIC 에서 REVOKE 했지만, Supabase 는 public 스키마 새 함수에 anon 실행 권한을
--       기본 권한(default privileges)으로 따로 준다. 함수 안 auth.uid() 검사로 anon 호출은
--       'unauthorized' 로 끝나지만, 방어 심층화를 위해 권한 자체를 회수한다.
-- 범위: 원장 전용 7개만. 회원 토큰 경로(submit_workout, save_lesson_precheck,
--       open_homework_loop)의 anon 권한은 그대로 둔다. authenticated 권한은 건드리지 않는다.
-- 멱등: REVOKE 는 여러 번 실행해도 결과가 같다.
-- 롤백: supabase/migrations/rollback/20261209050000_revoke_anon_trainer_rpc.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION public.complete_lesson_with_plan(uuid, jsonb, jsonb, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.review_workouts(uuid[], text, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.ack_risk_alert(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.upsert_member_condition(uuid, text, text, text, text, date, uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.resolve_member_condition(uuid, date, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.stop_plan_item(uuid, date, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_member_renewal_metrics(uuid, date, date) FROM anon;
