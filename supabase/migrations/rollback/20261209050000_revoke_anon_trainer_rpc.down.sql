-- 20261209050000_revoke_anon_trainer_rpc 롤백: Supabase 기본 권한 상태(anon EXECUTE)로 되돌린다.
GRANT EXECUTE ON FUNCTION public.complete_lesson_with_plan(uuid, jsonb, jsonb, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.review_workouts(uuid[], text, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.ack_risk_alert(uuid, text) TO anon;
GRANT EXECUTE ON FUNCTION public.upsert_member_condition(uuid, text, text, text, text, date, uuid, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.resolve_member_condition(uuid, date, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.stop_plan_item(uuid, date, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_member_renewal_metrics(uuid, date, date) TO anon;
