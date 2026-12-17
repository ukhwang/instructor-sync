-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v7 2단계 — ERD v7 업무 규칙 (시뮬레이션 v6 100개 · v7 공유 100개에서 확인한 규칙)
--
--  1. 수업 예약 출석 상태에 결석(absent) · 연기(postponed) 추가. 연기된 예약은 시간 칸을 비운다.
--  2. 숙제는 같은 플랜 · 같은 날 1줄, 수업은 예약 1건 = 1줄 (같은 날 수업 2번 가능).
--     workouts_day_key 를 부분 UNIQUE 두 개로 바꾸고, 그 키를 쓰는 RPC 4개를 같은 거래에서 고친다.
--  3. 플랜 교체 때 이전 플랜 종료일은 그 플랜의 마지막 기록일보다 앞당기지 않는다.
--  4. 통증 +3 알림은 이번 통증이 5점 이상일 때만 (1→4 같은 낮은 통증 소음 제거).
--  5. 동작 이름 UNIQUE 는 공통 라이브러리 안, 센터 안에서만 (가져온 복사본은 이름이 같아도 됨).
--  6. 플랜에는 우리 센터 동작 + 공통 라이브러리 동작만 (남의 센터 동작은 가져온 뒤에).
--  7. 새 RPC: 신체 측정 · 몸 상태 평가 · 관리 상태 · 플랜 대상 · 동작 공유/가져오기 · 노쇼 자동 처리.
--
-- 이 파일은 지금 앱이 부르는 RPC 의 이름·인자·응답 모양을 바꾸지 않는다.
-- 롤백: supabase/migrations/rollback/20261215010000_data_v7_rules.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. 수업 예약 상태 ───────────────────────────────────────────────────────
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_status_chk;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_status_chk
  CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled', 'absent', 'postponed'));

ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_no_overlap;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_no_overlap EXCLUDE USING gist (
  trainer_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status NOT IN ('cancelled', 'postponed'));

-- ── 2. 운동 하루 키 ─────────────────────────────────────────────────────────
ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_day_key;
CREATE UNIQUE INDEX IF NOT EXISTS workouts_home_day_key
  ON public.workouts (homework_id, performed_on) WHERE kind = 'home';
CREATE UNIQUE INDEX IF NOT EXISTS workouts_class_lesson_key
  ON public.workouts (lesson_id) WHERE kind = 'class';

-- ── 5. 동작 이름 UNIQUE 범위 ───────────────────────────────────────────────
ALTER TABLE public.exercise_catalog DROP CONSTRAINT IF EXISTS exercise_catalog_name_content_version_key;
CREATE UNIQUE INDEX IF NOT EXISTS exercise_catalog_library_name_key
  ON public.exercise_catalog (name, content_version) WHERE center_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS exercise_catalog_center_name_key
  ON public.exercise_catalog (center_id, name, content_version)
  WHERE center_id IS NOT NULL AND source_exercise_id IS NULL;

-- ── 기존 함수 수정 (본문은 원본 그대로, 표시한 줄만 바뀜) ───────────────────
