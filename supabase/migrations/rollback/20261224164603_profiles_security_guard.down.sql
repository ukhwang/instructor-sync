-- ─────────────────────────────────────────────────────────────────────────────
-- 롤백: public.profiles 컬럼 제한 및 INSERT 정책 복원
-- ─────────────────────────────────────────────────────────────────────────────

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "Trainers can insert own profile" ON public.profiles;
CREATE POLICY "Trainers can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);
