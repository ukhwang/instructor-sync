-- ─────────────────────────────────────────────────────────────────────────────
-- P0 보안 강화: public.profiles 직접 수정 권한 축소 (CWE-639 / CWE-269 방어)
--
-- 배경
--  * 기존 RLS("Trainers can update own profile")는 행 단위(auth.uid() = id)만 검사하여
--    로그인한 강사가 PostgREST로 자신의 is_pro(유료 승격) 또는 center_id(타 센터 위조)를
--    직접 UPDATE 할 수 있었다.
--  * 프로필 생성은 auth.users INSERT 트리거(handle_new_trainer)가 담당하므로
--    authenticated 의 직접 INSERT / DELETE 권한도 불필요하다.
--
-- 불변조건
--  * authenticated 역할은 자신의 profile 행에 대해 SELECT 와 UPDATE (name) 만 수행한다.
--  * is_pro, center_id, email, id, created_at 은 클라이언트/Data API 에서 직접 변경할 수 없다.
--  * anon 역할은 profiles 에 대한 모든 권한이 없다.
--
-- 롤백: supabase/migrations/rollback/20261224164603_profiles_security_guard.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Trainers can insert own profile" ON public.profiles;

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE (name) ON TABLE public.profiles TO authenticated;
