-- 롤백: 20261221010000_free_exercise_db_seed.sql
-- 이 시드가 넣은 초안(draft)만 지운다. 검수 후 published/archived 로 바뀐 행과 그 부위 연결은 남긴다.
-- exercise_body_parts 는 ON DELETE CASCADE 로 함께 지워진다.
DELETE FROM public.exercise_catalog
WHERE status = 'draft'
  AND center_id IS NULL
  AND source_note LIKE 'free-exercise-db:% (Unlicense)';
