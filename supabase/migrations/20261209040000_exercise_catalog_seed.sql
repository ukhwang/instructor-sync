-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 · 기본 운동 카탈로그 시드 + 동작 매핑 + 백필 재실행
--
-- 목적
--  * 운영 exercise_catalog 가 비어 있어 동작(homework_items)→카탈로그 매핑이 0건이고,
--    그래서 백필의 workout_items 가 0건이었다(data_v2_backfill_check().ok = false).
--  * 코드의 기본 운동 목록(lib/exercises/catalog.ts 의 seedRecords, 원본 lib/seed-exercises.ts
--    40개)을 published 카탈로그로 넣고, 기존 숙제 동작을 이름으로 연결한 뒤 백필을 다시 돌린다.
--
-- 규칙
--  * 시드 행: content_version 1, status 'published', source_note '기존 기본 운동 목록'
--    (seedRecords 와 같은 문구), reviewed_by 'seed-import:lib/exercises/catalog.ts',
--    reviewed_at 고정값. exercise_catalog_version_guard 가 요구하는 검토 칸을 채운다.
--    aliases/tags/equipment 는 seedRecords 와 같은 규칙(괄호 안 별칭, 분류 '/' 분리, 이름 속 도구어).
--  * 멱등: (name, content_version) UNIQUE 에 ON CONFLICT DO NOTHING. 이미 있는 행은 건드리지 않는다.
--  * 매핑(exercise_id 가 비어 있는 동작만, published 카탈로그만):
--      1순위 스냅샷 source='seed' 의 name 이 카탈로그 이름과 같음
--      2순위 정규화 이름 일치(소문자, 영숫자·한글 외 문자는 공백)  예) Bird Dog = Bird-Dog
--      3순위 괄호 앞 기본 이름의 정규화 일치                        예) 글루트 브릿지 (Glute Bridge)
--    같은 순위에 후보가 둘 이상이면 연결하지 않는다(모호). 한 숙제 안에서 같은 카탈로그로
--    두 동작이 겹치면 order_index 가 빠른 것 하나만 연결한다(homework_items_homework_exercise_key).
--  * 백필 재실행: 20261209020000 의 B~E 를 그대로 다시 실행한다(멱등). 추가로 C2:
--    동작별 결과가 없는 v1 제출(snapshot.version=1)은 snapshot.exercises[].id(= homework_items.id)
--    와 snapshot.result 로 옮긴다. completed = (result = 'complete'). 'partial'·'cant' 는 어떤
--    동작을 했는지 알 수 없으므로 false 로 둔다.
--
-- 롤백: supabase/migrations/rollback/20261209040000_exercise_catalog_seed.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO public.exercise_catalog (
  name, aliases, category, tags, equipment, default_cue,
  default_effort_kind, default_rep_count, default_hold_seconds,
  source_note, content_version, status, reviewed_by, reviewed_at)
SELECT v.name, v.aliases, v.category, v.tags, v.equipment, v.default_cue,
       v.default_effort_kind, v.default_rep_count::integer, v.default_hold_seconds::integer,
       '기존 기본 운동 목록', 1, 'published',
       'seed-import:lib/exercises/catalog.ts', '2026-12-09T00:00:00Z'::timestamptz
FROM (VALUES
  ('글루트 브릿지', ARRAY[]::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '골반을 말아올리며 엉덩이에 힘을 꽉 주고 1초 정지합니다.', 'reps', 15, NULL), -- seed-1
  ('사이드 라잉 클램쉘', ARRAY[]::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '골반이 뒤로 넘어가지 않게 고정하고 무릎을 벌립니다.', 'reps', 15, NULL), -- seed-2
  ('힙 힌지 드릴 (벽 터치)', ARRAY['벽 터치']::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY['벽']::text[], '무릎은 살짝만 굽히고 엉덩이를 뒤쪽 벽으로 밀어냅니다.', 'reps', 12, NULL), -- seed-3
  ('버드독 (Bird-Dog)', ARRAY['Bird-Dog']::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '허리가 꺾이지 않도록 복압을 잡고 반대 손발을 뻗습니다.', 'reps', 10, NULL), -- seed-4
  ('싱글 레그 데드리프트 (맨몸)', ARRAY['맨몸']::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '지지하는 발바닥 전체로 바닥을 누르며 균형을 잡습니다.', 'reps', 10, NULL), -- seed-5
  ('런지 & 힙 플렉서 스트레칭', ARRAY[]::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '골반을 앞으로 밀어 장요근이 길어지는 느낌을 유지합니다.', 'hold', NULL, 30), -- seed-6
  ('90-90 고관절 회전 스트레칭', ARRAY[]::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '상체를 세우고 양 무릎을 바닥에 지그시 눌러줍니다.', 'reps', 10, NULL), -- seed-7
  ('개구리 자세 고관절 모빌리티', ARRAY[]::text[], '고관절/둔근', ARRAY['고관절', '둔근']::text[], ARRAY[]::text[], '무릎을 넓게 벌리고 엉덩이를 뒤로 앉히며 안쪽 허벅지를 늘립니다.', 'reps', 10, NULL), -- seed-8
  ('흉추 회전 (오픈 북)', ARRAY['오픈 북']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '골반은 고정하고 갈비뼈와 시선이 함께 회전합니다.', 'reps', 10, NULL), -- seed-9
  ('고양이-소 자세 (캣 카우)', ARRAY['캣 카우']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '척추 마디마디를 하나씩 움직인다는 느낌으로 분절합니다.', 'reps', 10, NULL), -- seed-10
  ('월 슬라이드 (Wall Slide)', ARRAY['Wall Slide']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '팔꿈치와 손등이 벽에서 떨어지지 않게 천천히 올립니다.', 'reps', 12, NULL), -- seed-11
  ('흉추 폼롤러 신전', ARRAY[]::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY['폼롤러']::text[], '폼롤러를 등 뒤에 대고 숨을 내쉬며 가슴을 열어줍니다.', 'reps', 10, NULL), -- seed-12
  ('프론 Y-T-W 레이즈', ARRAY[]::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '승모근 대신 날개뼈 안쪽과 하부 승모근에 힘을 줍니다.', 'reps', 10, NULL), -- seed-13
  ('스레드 더 니들 (Thread the needle)', ARRAY['Thread the needle']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '한쪽 팔을 반대 겨드랑이 밑으로 깊숙이 밀어 넣습니다.', 'reps', 10, NULL), -- seed-14
  ('숄더 디스로케이션 (밴드/수건)', ARRAY['밴드', '수건']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY['밴드']::text[], '팔꿈치를 펴고 어깨 가동범위 내에서 부드럽게 넘깁니다.', 'reps', 12, NULL), -- seed-15
  ('소원근/후면 삼각근 릴리즈 (볼)', ARRAY['볼']::text[], '흉추/어깨', ARRAY['흉추', '어깨']::text[], ARRAY[]::text[], '마사지볼을 겨드랑이 뒤쪽에 대고 좌우로 굴립니다.', 'hold', NULL, 40), -- seed-16
  ('데드버그 (Deadbug)', ARRAY['Deadbug']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '허리가 바닥에서 뜨지 않도록 아랫배를 바닥으로 누릅니다.', 'reps', 12, NULL), -- seed-17
  ('플랭크 (기본)', ARRAY['기본']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '엉덩이가 들리거나 허리가 꺾이지 않게 일직선을 유지합니다.', 'hold', NULL, 30), -- seed-18
  ('사이드 플랭크', ARRAY[]::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '아래쪽 옆구리를 들어 올려 어깨와 골반이 평행하게 유지합니다.', 'hold', NULL, 20), -- seed-19
  ('맥길 빅3 컬업 (Curl-Up)', ARRAY['Curl-Up']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '목만 당기지 말고 갈비뼈를 골반 쪽으로 살짝 조입니다.', 'reps', 8, NULL), -- seed-20
  ('베어 홀드 (Bear Hold)', ARRAY['Bear Hold']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '무릎을 바닥에서 3cm만 띄우고 중립 척추를 유지합니다.', 'hold', NULL, 25), -- seed-21
  ('팔로프 프레스 (밴드/수건)', ARRAY['밴드', '수건']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY['밴드']::text[], '몸통이 돌아가지 않게 코어로 저항하며 앞으로 뻗습니다.', 'reps', 10, NULL), -- seed-22
  ('할로우 바디 홀드', ARRAY[]::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '허리를 바닥에 완전히 밀착시키고 팔다리를 뻗습니다.', 'hold', NULL, 20), -- seed-23
  ('복식 호흡 & 복압 훈련 (90/90)', ARRAY['90', '90']::text[], '코어/척추', ARRAY['코어', '척추']::text[], ARRAY[]::text[], '숨을 들이마실 때 갈비뼈와 배 전체가 360도로 팽창합니다.', 'reps', 10, NULL), -- seed-24
  ('벽 발목 배측굴곡 모빌리티', ARRAY[]::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY['벽']::text[], '뒤꿈치가 바닥에서 뜨지 않은 채 무릎을 벽으로 터치합니다.', 'reps', 12, NULL), -- seed-25
  ('카프 레이즈 (비복근/가자미근)', ARRAY['비복근', '가자미근']::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY[]::text[], '엄지발가락 쪽으로 체중을 실어 뒤꿈치를 높이 들어 올립니다.', 'reps', 15, NULL), -- seed-26
  ('단족 운동 (Short Foot / 아치 활성화)', ARRAY['Short Foot', '아치 활성화']::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY[]::text[], '발가락을 구부리지 않고 발바닥 아치를 위로 당겨 올립니다.', 'reps', 10, NULL), -- seed-27
  ('대퇴사두근 스트레칭 (카우치 스트레칭)', ARRAY['카우치 스트레칭']::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY[]::text[], '벽에 정강이를 대고 상체를 세워 앞벅지를 강하게 늘립니다.', 'hold', NULL, 30), -- seed-28
  ('햄스트링 액티브 스트레칭', ARRAY[]::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY[]::text[], '누워서 허벅지 뒤를 잡고 무릎을 천천히 펴줍니다.', 'reps', 10, NULL), -- seed-29
  ('사이드 런지 (내전근 가동성)', ARRAY['내전근 가동성']::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY[]::text[], '가슴을 펴고 한쪽 엉덩이를 뒤로 앉히며 안쪽 허벅지를 늘립니다.', 'reps', 10, NULL), -- seed-30
  ('종아리 폼롤러 릴리즈', ARRAY[]::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY['폼롤러']::text[], '종아리 아래에 롤러를 두고 발목을 돌리며 뭉친 곳을 풉니다.', 'hold', NULL, 40), -- seed-31
  ('발목 외번 밴드 운동', ARRAY[]::text[], '발목/하체', ARRAY['발목', '하체']::text[], ARRAY['밴드']::text[], '발목을 바깥쪽으로 당기며 비골근을 활성화합니다.', 'reps', 15, NULL), -- seed-32
  ('친 턱 (Chin Tuck / 거북목 교정)', ARRAY['Chin Tuck', '거북목 교정']::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '턱을 아래로 당겨 뒤통수가 길어지는 느낌을 만듭니다.', 'reps', 10, NULL), -- seed-33
  ('흉쇄유돌근 & 사각근 릴리즈', ARRAY[]::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '고개를 반대로 돌리고 목 옆 근육을 손가락으로 가볍게 풉니다.', 'hold', NULL, 30), -- seed-34
  ('소흉근 벽 스트레칭', ARRAY[]::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY['벽']::text[], '팔꿈치를 벽에 대고 상체를 앞으로 돌려 가슴 앞쪽을 늘립니다.', 'hold', NULL, 30), -- seed-35
  ('견갑골 푸쉬업 (Scapular Push-Up)', ARRAY['Scapular Push-Up']::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '팔꿈치는 펴둔 채 날개뼈만 모았다가 밀어냅니다.', 'reps', 12, NULL), -- seed-36
  ('코브라 자세 (상부 흉추 신전)', ARRAY['상부 흉추 신전']::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '어깨를 내리고 쇄골을 양옆으로 펼치며 가슴을 듭니다.', 'reps', 10, NULL), -- seed-37
  ('광배근 스트레칭 (기둥 잡기)', ARRAY['기둥 잡기']::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY['기둥']::text[], '기둥을 잡고 엉덩이를 뒤로 빼며 겨드랑이 아래를 늘립니다.', 'hold', NULL, 30), -- seed-38
  ('상부 승모근 스트레칭', ARRAY[]::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '손으로 머리를 부드럽게 옆으로 당겨 목 옆선을 늘립니다.', 'hold', NULL, 20), -- seed-39
  ('프론 암 리프트 (등 상부 활성화)', ARRAY['등 상부 활성화']::text[], '목/상체', ARRAY['목', '상체']::text[], ARRAY[]::text[], '엎드려서 엄지손가락을 하늘로 향하게 하고 팔을 들어 올립니다.', 'reps', 12, NULL) -- seed-40
) AS v(name, aliases, category, tags, equipment, default_cue,
       default_effort_kind, default_rep_count, default_hold_seconds)
ON CONFLICT (name, content_version) DO NOTHING;

-- ── 동작 → 카탈로그 매핑 ───────────────────────────────────────────────────
WITH cat AS (
  SELECT ec.id, ec.name,
         btrim(regexp_replace(lower(ec.name), '[^0-9a-z가-힣]+', ' ', 'g')) AS n,
         btrim(regexp_replace(lower(regexp_replace(ec.name, '\s*\([^)]*\)\s*$', '')),
                              '[^0-9a-z가-힣]+', ' ', 'g')) AS b
  FROM public.exercise_catalog ec
  WHERE ec.status = 'published'
), items AS (
  SELECT hi.id, hi.homework_id, hi.order_index,
         CASE WHEN hi.exercise_snapshot->>'source' = 'seed'
              THEN NULLIF(hi.exercise_snapshot->>'name', '') END AS snap_name,
         btrim(regexp_replace(lower(hi.name), '[^0-9a-z가-힣]+', ' ', 'g')) AS n,
         btrim(regexp_replace(lower(regexp_replace(hi.name, '\s*\([^)]*\)\s*$', '')),
                              '[^0-9a-z가-힣]+', ' ', 'g')) AS b
  FROM public.homework_items hi
  WHERE hi.exercise_id IS NULL
), candidates AS (
  SELECT i.id AS item_id, i.homework_id, i.order_index, c.id AS exercise_id, 1 AS rank
    FROM items i JOIN cat c ON c.name = i.snap_name
  UNION ALL
  SELECT i.id, i.homework_id, i.order_index, c.id, 2
    FROM items i JOIN cat c ON c.n = i.n AND i.n <> ''
  UNION ALL
  SELECT i.id, i.homework_id, i.order_index, c.id, 3
    FROM items i JOIN cat c ON c.b = i.b AND i.b <> ''
), best AS (
  SELECT item_id, homework_id, order_index, min(rank) AS rank
  FROM candidates GROUP BY item_id, homework_id, order_index
), chosen AS (
  SELECT b.item_id, b.homework_id, b.order_index, min(c.exercise_id::text)::uuid AS exercise_id
  FROM best b
  JOIN candidates c ON c.item_id = b.item_id AND c.rank = b.rank
  GROUP BY b.item_id, b.homework_id, b.order_index
  HAVING count(DISTINCT c.exercise_id) = 1
), deduped AS (
  SELECT DISTINCT ON (ch.homework_id, ch.exercise_id) ch.item_id, ch.homework_id, ch.exercise_id
  FROM chosen ch
  WHERE NOT EXISTS (
    SELECT 1 FROM public.homework_items x
    WHERE x.homework_id = ch.homework_id AND x.exercise_id = ch.exercise_id)
  ORDER BY ch.homework_id, ch.exercise_id, ch.order_index
)
UPDATE public.homework_items hi
   SET exercise_id = d.exercise_id
  FROM deduped d
 WHERE hi.id = d.item_id
   AND hi.exercise_id IS NULL;

-- ── 백필 재실행 (20261209020000 B~E + v1 제출 C2) ─────────────────────────
DO $$
DECLARE
  v_workouts integer;
  v_items integer;
  v_items_v1 integer;
BEGIN
  -- B) 제출 → 운동 줄
  INSERT INTO public.workouts (trainer_id, homework_id, performed_on, kind, request_id, created_at)
  SELECT h.trainer_id, s.homework_id, (s.submitted_at AT TIME ZONE 'Asia/Seoul')::date,
         'home', s.id, s.submitted_at
    FROM public.homework_submissions s
    JOIN public.homework h ON h.id = s.homework_id
   WHERE NOT EXISTS (
           SELECT 1 FROM public.workouts w
           WHERE w.homework_id = s.homework_id AND w.request_id = s.id)
  ON CONFLICT (homework_id, performed_on, kind) DO NOTHING;
  GET DIAGNOSTICS v_workouts = ROW_COUNT;

  -- C) 동작 결과 → 운동 상세
  INSERT INTO public.workout_items (workout_id, exercise_id, completed, pain_score, created_at)
  SELECT w.id, hi.exercise_id, r.completed, NULL, s.submitted_at
    FROM public.homework_item_results r
    JOIN public.homework_submissions s ON s.id = r.submission_id
    JOIN public.homework_items hi ON hi.id = r.homework_item_id
    JOIN public.workouts w ON w.homework_id = r.homework_id AND w.request_id = s.id
   WHERE hi.exercise_id IS NOT NULL
  ON CONFLICT (workout_id, exercise_id) DO NOTHING;
  GET DIAGNOSTICS v_items = ROW_COUNT;

  -- C2) 동작별 결과가 없는 v1 제출 → snapshot.exercises + result
  INSERT INTO public.workout_items (workout_id, exercise_id, completed, pain_score, created_at)
  SELECT w.id, hi.exercise_id, (s.snapshot->>'result') = 'complete', NULL, s.submitted_at
    FROM public.homework_submissions s
    JOIN public.workouts w ON w.homework_id = s.homework_id AND w.request_id = s.id
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(s.snapshot->'exercises') = 'array'
           THEN s.snapshot->'exercises' ELSE '[]'::jsonb END) AS e
    JOIN public.homework_items hi ON hi.homework_id = s.homework_id AND hi.id::text = e->>'id'
   WHERE hi.exercise_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.homework_item_results r WHERE r.submission_id = s.id)
  ON CONFLICT (workout_id, exercise_id) DO NOTHING;
  GET DIAGNOSTICS v_items_v1 = ROW_COUNT;

  -- D) 제출 불편함 → 부위 없는 통증 점수
  UPDATE public.workout_items wi
     SET pain_score = (s.snapshot->>'discomfort_level')::smallint
    FROM public.workouts w
    JOIN public.homework_submissions s ON s.id = w.request_id
   WHERE wi.workout_id = w.id
     AND wi.pain_score IS NULL
     AND s.snapshot->>'discomfort_level' ~ '^([1-9]|10)$';

  -- E) 통증 로그 → 같은 날짜 운동 줄의 통증 점수
  UPDATE public.workout_items wi
     SET pain_score = lvl.level
    FROM (
      SELECT w.id AS workout_id, max((l.payload->>'pain_level')::smallint) AS level
        FROM public.homework_logs l
        JOIN public.workouts w ON w.homework_id = l.homework_id
                              AND w.kind = 'home'
                              AND w.performed_on = (l.created_at AT TIME ZONE 'Asia/Seoul')::date
       WHERE l.kind = 'pain'
         AND l.payload->>'pain_level' ~ '^([1-9]|10)$'
       GROUP BY w.id
    ) lvl
   WHERE wi.workout_id = lvl.workout_id
     AND wi.pain_score IS NULL
     AND lvl.level BETWEEN 1 AND 10;

  RAISE NOTICE 'exercise catalog seed backfill: workouts %, items %, v1 items %',
    v_workouts, v_items, v_items_v1;
END $$;
