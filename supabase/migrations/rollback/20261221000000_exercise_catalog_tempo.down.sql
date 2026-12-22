-- 롤백: 20261221000000_exercise_catalog_tempo.sql
-- 먼저 20261221010000_free_exercise_db_seed.down.sql 을 실행한다.
-- 주의: 이 열에 저장된 템포 값은 published 행 것까지 모두 사라진다.
ALTER TABLE public.exercise_catalog DROP COLUMN IF EXISTS default_seconds_per_rep;
