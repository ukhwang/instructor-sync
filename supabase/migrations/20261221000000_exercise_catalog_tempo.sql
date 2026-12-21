-- 스키마 확장: 동작별 음성 코칭 템포(한 회당 초).
-- 3티어 값(5, 3, 1.5)을 담는다. 기존 행은 NULL 로 두고, 앱은 NULL 이면 지금처럼 3초를 쓴다.
-- 되돌리기: supabase/migrations/rollback/20261221000000_exercise_catalog_tempo.down.sql
ALTER TABLE public.exercise_catalog
  ADD COLUMN IF NOT EXISTS default_seconds_per_rep numeric(3,1)
    CHECK (default_seconds_per_rep IS NULL OR (default_seconds_per_rep > 0 AND default_seconds_per_rep <= 10));

COMMENT ON COLUMN public.exercise_catalog.default_seconds_per_rep IS
  '음성 코칭 기본 템포(한 회당 초). 느린 통제형 5, 일반 근력형 3, 빠른 반복형 1.5. NULL 이면 앱 기본값.';
