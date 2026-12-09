-- 20261209040000_exercise_catalog_seed 롤백.
-- 시드 행(reviewed_by = 'seed-import:lib/exercises/catalog.ts')과 그 행을 가리키는 운동 상세를 지운다.
-- 주의: 적용 이후 새로 쌓인 기록 중 시드 동작을 가리키는 workout_items·위험 알림도 함께 지워진다
--       (workout_items.exercise_id 는 ON DELETE RESTRICT 라 먼저 지워야 한다).
--       homework_items.exercise_id 는 FK ON DELETE SET NULL 로 비워진다. workouts 줄은 남긴다
--       (20261209020000 백필이 만든 줄과 같은 의미이므로).
DELETE FROM public.workout_items wi
 USING public.exercise_catalog ec
 WHERE wi.exercise_id = ec.id
   AND ec.reviewed_by = 'seed-import:lib/exercises/catalog.ts';
DELETE FROM public.exercise_catalog
 WHERE reviewed_by = 'seed-import:lib/exercises/catalog.ts';
