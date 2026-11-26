# 집중 케어 프로그램 확장 — 상세 기획·연동 아키텍처 설계서

> 문서 상태: **제안 (구현·판매 약속 아님)**
> 작성일: 2026-11-26 · 기준 코드: `main` `7a1b0e8`
> 이 문서는 `PRODUCT_BASELINE.md`의 **현재 제외 항목(결제·구독, 카카오 자동 발송/알림톡)** 을 바꾸는 제안을 담는다. 채택하려면 결정권자가 기준 문서를 갱신해야 하며, 그 전까지 이 문서는 기준을 바꾸지 않는다.
> 데이터 불변조건은 `DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md`, 토큰·멱등 계약은 `POSTGRES_ARCHITECTURE_DECISION.md` §7을 따른다. 법률 관련 서술은 리스크 정리일 뿐 법률 의견이 아니다.

---

## 0. 요약 (먼저 읽을 것)

1. **새 테이블을 기존 `homework` 파이프라인 위에 얹는다.** 주차별 루틴은 새 숙제 엔진을 만들지 않고, 기존 `homework`/`homework_items` 행으로 "주차 숙제"를 만들어 쓴다(`enrollment_id`, `program_week` 컬럼만 추가). 회원 화면, 음성 코치(`VoiceCoachSession`), 마일스톤 리포트, 상담 큐가 그대로 동작한다.
2. **회원 링크는 하나로 고정한다.** 4060 회원에게 매주 새 링크를 보내지 않는다. 등록(enrollment)마다 **해시 저장 "프로그램 패스" 토큰**을 하나 발급하고, 같은 `/h/[token]` 경로가 토큰 형식으로 분기한다. 로그인은 여전히 없다.
3. **스트릭은 일일 체크인 테이블로 계산한다.** `homework_submissions`는 숙제당 1건(UNIQUE)이라 매일 기록을 받을 수 없다. 별도 `program_checkins(enrollment_id, practice_date)` UNIQUE로 하루 1회를 DB가 보장하고, 같은 트랜잭션에서 점수 원장과 스트릭 캐시를 갱신한다.
4. **"못함"도 기록하면 점수를 준다.** 게이미피케이션이 통증을 참고 하도록 압박하면 안 된다. 점수는 "완료"가 아니라 "솔직한 기록"에 기본을 주고, 불편함 6 이상이면 완료 보너스를 주지 않는다.
5. **랭킹은 현재 토큰 불변조건과 충돌한다.** "토큰은 다른 회원 데이터 접근을 부여하지 않는다"를 지키려면 랭킹은 **본인 동의(opt-in) + 별명 + 점수만** 노출해야 한다. 이 예외는 결정권자 승인 사항이다.
6. **알림 0원 경로는 Web Push가 아니다.** 4060 회원 대부분은 카카오톡 인앱 브라우저에서 링크를 연다. 인앱 브라우저에서는 Web Push를 쓸 수 없고, iOS는 홈 화면에 설치한 PWA에서만 된다. 1단계는 **휴대폰 기본 캘린더 반복 알림(.ics)** + 원장 수동 카톡 리마인드, 2단계 Web Push, 3단계 알림톡(유료·건당 과금)이다.
7. **수익화 1단계에서 플랫폼은 돈을 중개하지 않는다.** 회원은 원장에게 현장 결제하고, 플랫폼은 원장에게 **구독 + 프로그램 발급권(크레딧)** 을 판다. 인앱 결제·수수료(2단계)는 전자금융·통신판매중개 의무와 환불 분쟁 책임이 따라와 1인 개발 범위를 넘는다.
8. **"도수치료처럼 몸을 케어"는 카피뿐 아니라 행위 자체가 리스크다.** 비의료인의 척추·관절 교정 목적 수기 시술은 무면허 의료행위로 처벌된 사례가 있다. 제품은 "움직임 관찰 + 운동 지도"로 범위를 정하고, `진단·치료·재활·처방·교정` 표현을 쓰지 않는다. 체형·불편함 기록은 **건강 관련 민감정보**일 수 있어 별도 동의가 필요하다.

---

## 1. 현재 코드베이스 사실 확인 (설계 근거)

| 영역 | 실제 위치 | 이 설계에 미치는 영향 |
| --- | --- | --- |
| 강사·회원 소유권 | `members.trainer_id`, `members_id_trainer_key UNIQUE(id, trainer_id)` (`20261114000000_lessons_scheduler.sql`) | 신규 테이블은 모두 `FOREIGN KEY (member_id, trainer_id) REFERENCES members(id, trainer_id)` 복합 FK 패턴을 따른다 |
| 숙제 | 테이블명은 `homework`(단수). `token TEXT UNIQUE NOT NULL`, `status draft/sent/opened/logged/revoked`, `lesson_id`, `assignment_purpose routine/focus/review`, `source_homework_id` | 주차 숙제도 이 행을 쓴다. 토큰이 NOT NULL이라 내부용 난수 토큰을 채운다 |
| 숙제 동작 | `homework_items` — `order_index` 1~20(`20261120120000`), `effort_kind`, `reps`, `hold_seconds`, `seconds_per_rep`, `rest_seconds`, `per_side`, `requirement`, `exercise_snapshot` | 프로그램 템플릿 동작 컬럼을 같은 모양으로 맞춰 "복사만으로" 주차 숙제를 만든다 |
| 생성 RPC | `create_homework_v2(p_request_id, …)` — `homework_assignment_requests`로 멱등 | 프로그램 주차 생성도 같은 잠금·멱등 패턴 |
| 제출 | `homework_submissions` **UNIQUE(homework_id)**, 불변 스냅샷+SHA-256; `submit_homework_feedback_v2(p_token, p_completed_item_ids, p_discomfort_level, p_note, p_request_id)` | 숙제당 1회 제출 → 일일 스트릭에는 쓸 수 없음. 별도 체크인 테이블 필요 |
| 공개 열기 | `open_homework(p_token)` SECURITY DEFINER, anon 실행 | 패스용 `open_program_pass`를 같은 스타일로 추가 |
| 회원 화면 | `app/h/[token]/page.tsx`(`force-dynamic`, noindex) → `MemberHomeworkContainer` → `components/homework/MemberHomeworkClient.tsx`(1,120줄), `app/h/[token]/VoiceCoachSession.tsx`(700줄) | 동작 카드·음성 코치는 재사용, 상단에 Why 카드·스트릭 영역만 추가 |
| 운동 DB | `lib/exercises/master-db.ts` 1,334종(재활 34 + 헬스), lazy hydrate, 설명 JSON 동적 import, 클라이언트 선형 검색 | 프로그램 빌더도 이 클라이언트 검색을 쓴다. 서버 DB에 1,334종을 복제하지 않는다 |
| 일정 | `lessons`(EXCLUDE 겹침 금지, `complete_lesson`이 패키지 차감) | 방문 평가를 `lesson_id`에 연결 |
| 공개 리포트 | `milestone_reports`(24 hex 토큰, 30일 만료, 최소 DTO) | 토큰 공개 DTO 최소화의 선례 |
| 강사 Pro | `profiles.is_pro`; `toggle_pro_status()`는 `20260920115204`에서 authenticated 실행 권한 회수됨 | 이용권은 **서버 전용 원장(ledger)** 로 따로 둔다. 클라이언트가 바꿀 수 있는 플래그를 쓰지 않는다 |
| 서버 상태 패턴 | `components/schedules/useScheduleBoard.ts`(TanStack Query `useQuery`/`useMutation`) + `app/actions/schedules.ts`(Server Action) | 신규 강사 화면 쓰기 패턴의 선례 |
| 클라이언트 상태 | `stores/homework-draft-store.ts`, `stores/schedule-ui-store.ts`(Zustand) | 프로그램 빌더 초안만 Zustand, 서버 데이터는 넣지 않음 |
| 무료 티어 방어 | `docs/FREE_TIER_COST_GUARD_2026-11-20.md`, `middleware.ts`(공개 경로 Auth 0회), `next.config.ts`(`images.unoptimized`), `vercel.json` cron 하루 1회 | `/h/*` 공개 경로 유지, 미디어는 GitHub raw/외부 링크, Vercel Cron으로 시각 알림 불가 → Supabase `pg_cron` |
| AI 호출 | 현재 없음(`generateWhyAction`, `lib/homework-why.ts`는 규칙 기반) | Why 초안 AI는 3단계에서 Supabase Edge Function 경유로만 |

> 요청서의 `homeworks`는 실제 테이블명이 `homework`다. 자체 PostgreSQL 목표 모델(ADR-001)에서만 `app.homeworks`로 바뀐다. 이 설계의 SQL은 현재 Supabase 이름을 쓴다.

---

## 2. 제품 모델 정의

### 2.1 상품 두 가지

| 상품 | 구성 | 원장 판매 예시(가설) | 회원 경험 |
| --- | --- | --- | --- |
| **A. 오프라인 집중 케어 + 홈 프로그램** | 방문 1회(움직임 관찰·운동 지도 60~90분) → 원장이 평가 기록 → 4주 홈 프로그램 배정 | 1회 10~15만 원 | 방문 후 카톡으로 패스 링크 1개 수신, 4주 동안 매일 같은 링크 |
| **B. 온라인 강의 + 맞춤 숙제 커리큘럼** | 주차별 영상(외부 링크) + 주차 숙제, 방문 없이 시작 가능(초기 설문으로 대체) | 4주 3~6만 원(가설) | 같은 패스 링크에서 이번 주 영상 + 숙제 |

두 상품은 같은 데이터 모델(`care_programs.kind`)로 처리한다. B는 A의 부분집합(평가 없이 등록)이다.

### 2.2 사용자 흐름 (기존 4단계 흐름과의 관계)

```
[기존] 회원 선택 → 10초 출제(QuickAssignDrawer) → 카톡 복사 → /h/<숙제토큰> → 완료/못함 제출 → 다음 수업 확인
[신규] 방문 수업(lessons) → 평가 기록(관찰→운동 방향→회원용 Why) → 프로그램 원클릭 배정(발급권 1장 차감)
       → 카톡으로 패스 링크 1회 전송 → /h/<패스토큰> 매일: 오늘 숙제 → 체크인 → 스트릭·점수
       → 주차 전환 시 다음 주 숙제 자동 생성 → 원장은 회원 상세·상담 큐에서 기록 확인 → 재등록 상담
```

두 흐름은 공존한다. 프로그램 진행 중인 회원에게도 10초 출제를 그대로 쓸 수 있고, 그 숙제는 별도 링크로 나간다(§4.4).

### 2.3 범위 밖 (이번 확장에서도 제외)

- 다강사·직원 권한·지점 통합(기준 문서의 "센터당 원장 1계정" 유지)
- 영상 직접 호스팅(Storage 1GB 무료 한도를 영상이 바로 소진) → YouTube 일부공개/Vimeo 링크만
- 의료적 판단·통증 실시간 모니터링·응급 대응
- 회원 계정·앱 설치

---

## 3. 데이터 모델과 RLS

### 3.1 설계 원칙 (기존 마이그레이션 관례 그대로)

- 모든 신규 테이블: `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL … FROM PUBLIC, anon, authenticated`, 강사는 `GRANT SELECT` + `USING (trainer_id = (SELECT auth.uid()))` 정책만.
- **쓰기는 전부 `SECURITY DEFINER` RPC**, `SET search_path = ''`, 첫 줄에서 `auth.uid()` 확인, 결과는 `jsonb {success, reason}`.
- 하위 레코드는 `(parent_id, trainer_id)` 복합 FK로 부모 소유권을 못 벗어나게 한다(`lessons_member_owner_fk` 패턴).
- 멱등: 강사 쓰기는 `(trainer_id, request_id)` 예약 테이블, 회원 쓰기는 `(enrollment_id, request_id)` UNIQUE.
- 신규 공개 토큰은 ADR-001 §7 계약대로 **32바이트 base64url 43자, SHA-256 해시만 저장**. 기존 숙제 토큰(원문 저장)은 바꾸지 않는다.
- 각 마이그레이션 하단에 `-- ROLLBACK:` 블록(기존 `20261114*` 관례).

### 3.2 ERD

```
auth.users ─┬─ profiles
            ├─ members ──────────────┬─ lessons
            │     │ (id,trainer_id)  ├─ homework ── homework_items / homework_submissions
            │     │                  │      ▲ enrollment_id, program_week (신규 컬럼)
            │     ├─ member_consents │      │
            │     ├─ member_assessments ────┤
            │     └─ program_enrollments ───┘──┬─ program_checkins ── point_events
            │              ▲                    ├─ enrollment_streaks (캐시)
            │              │ program_snapshot   └─ push_subscriptions (2단계)
            ├─ care_programs ── care_program_weeks ── care_program_week_items
            │                └─ care_program_media (온라인 강의 링크)
            ├─ trainer_credit_ledger / trainer_subscriptions (서버 전용 쓰기)
            └─ offline_sales (원장 현장 결제 기록)
```

### 3.3 마이그레이션 파일 계획

| 파일(제안) | 내용 | 단계 |
| --- | --- | --- |
| `supabase/migrations/20261201000000_care_programs.sql` | `care_programs`, `care_program_weeks`, `care_program_week_items`, `care_program_media`, 템플릿 저장 RPC | 1 |
| `supabase/migrations/20261201010000_member_assessments_consents.sql` | `member_consents`, `member_assessments`, 평가 기록·정정 RPC | 1 |
| `supabase/migrations/20261201020000_program_enrollments.sql` | `program_enrollments`, `enrollment_requests`, `homework.enrollment_id/program_week`, `create_program_enrollment`, `open_program_pass`, 패스 회수/재발급 | 1 |
| `supabase/migrations/20261201030000_program_checkins_points.sql` | `program_checkins`, `point_events`, `enrollment_streaks`, `submit_program_checkin`, `rebuild_enrollment_streak` | 1 |
| `supabase/migrations/20261201040000_trainer_credits.sql` | `trainer_credit_ledger`, `trainer_subscriptions`, `offline_sales` | 1 |
| `supabase/migrations/20261215000000_program_leaderboard.sql` | 랭킹 동의 컬럼, `get_program_leaderboard` | 2 |
| `supabase/migrations/20261215010000_push_notifications.sql` | `push_subscriptions`, `notification_jobs`, pg_cron 등록 | 2 |

### 3.4 핵심 DDL (요지 — 실제 마이그레이션은 이 구조를 따른다)

#### (1) 프로그램 템플릿

```sql
CREATE TABLE public.care_programs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('offline_care', 'online_course')),
  title         text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 60),
  summary       text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 300),
  focus_tags    text[] NOT NULL DEFAULT '{}',            -- '발/발목','허리/코어' (master-db EXERCISE_REGIONS 재사용 + '발/발목')
  duration_weeks smallint NOT NULL CHECK (duration_weeks BETWEEN 1 AND 12),
  days_per_week smallint NOT NULL DEFAULT 5 CHECK (days_per_week BETWEEN 1 AND 7),
  list_price_krw integer CHECK (list_price_krw IS NULL OR list_price_krw BETWEEN 0 AND 10000000), -- 표시용, 결제 아님
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  version       integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT care_programs_id_trainer_key UNIQUE (id, trainer_id)
);

CREATE TABLE public.care_program_weeks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id  uuid NOT NULL,
  trainer_id  uuid NOT NULL,
  week_index  smallint NOT NULL CHECK (week_index BETWEEN 1 AND 12),
  title       text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 60),
  why_text    text NOT NULL DEFAULT '' CHECK (char_length(why_text) <= 500), -- 회원 공개 문구
  CONSTRAINT care_program_weeks_owner_fk FOREIGN KEY (program_id, trainer_id)
    REFERENCES public.care_programs (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT care_program_weeks_program_week_key UNIQUE (program_id, week_index),
  CONSTRAINT care_program_weeks_id_trainer_key UNIQUE (id, trainer_id)
);

-- homework_items 와 같은 모양 → 주차 숙제 생성은 INSERT … SELECT 복사
CREATE TABLE public.care_program_week_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id         uuid NOT NULL,
  trainer_id      uuid NOT NULL,
  order_index     smallint NOT NULL CHECK (order_index BETWEEN 1 AND 20),  -- MAX_HOMEWORK_ITEMS 와 동일
  block           text NOT NULL CHECK (block IN ('activate', 'strengthen', 'stretch', 'other')),
  exercise_key    text,          -- master-db id ('rehab-…' / 'ex-0001'); 검색·미디어 매칭용
  name            text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  cue             text NOT NULL DEFAULT '',
  target_sets     integer NOT NULL DEFAULT 3 CHECK (target_sets BETWEEN 1 AND 10),
  target_reps     text NOT NULL DEFAULT '10회',
  effort_kind     text NOT NULL DEFAULT 'reps' CHECK (effort_kind IN ('reps', 'hold')),
  reps            integer, hold_seconds integer,
  seconds_per_rep numeric(4,1) NOT NULL DEFAULT 3.0,
  rest_seconds    integer NOT NULL DEFAULT 20,
  per_side        boolean NOT NULL DEFAULT false,
  requirement     text NOT NULL DEFAULT 'required' CHECK (requirement IN ('required', 'optional')),
  exercise_snapshot jsonb CHECK (exercise_snapshot IS NULL OR jsonb_typeof(exercise_snapshot) = 'object'),
  CONSTRAINT cpwi_week_owner_fk FOREIGN KEY (week_id, trainer_id)
    REFERENCES public.care_program_weeks (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT cpwi_week_order_key UNIQUE (week_id, order_index)
);

-- 온라인 강의: 영상은 외부 링크만 (Storage·Egress 0)
CREATE TABLE public.care_program_media (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id     uuid NOT NULL,
  trainer_id  uuid NOT NULL,
  order_index smallint NOT NULL CHECK (order_index BETWEEN 1 AND 10),
  title       text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  url         text NOT NULL CHECK (url ~ '^https://(www\.youtube\.com|youtu\.be|player\.vimeo\.com|vimeo\.com)/'),
  duration_sec integer CHECK (duration_sec IS NULL OR duration_sec BETWEEN 1 AND 7200),
  CONSTRAINT cpm_week_owner_fk FOREIGN KEY (week_id, trainer_id)
    REFERENCES public.care_program_weeks (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT cpm_week_order_key UNIQUE (week_id, order_index)
);
```

- **템플릿 저장 RPC** `save_care_program(p_request_id uuid, p_program_id uuid NULL, p_payload jsonb)`: 프로그램·주차·동작을 한 트랜잭션에서 전체 교체(주차/동작 DELETE 후 INSERT), `version + 1`. `published` 프로그램을 고쳐도 **이미 배정된 회원은 등록 시점 스냅샷을 쓰므로 영향 없음**(아래 (3)).
- 템플릿 수: 강사당 수십 개, 동작 행 수천 개 수준이라 무료 500MB에 영향 없음.

#### (2) 동의와 평가 기록

```sql
CREATE TABLE public.member_consents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id  uuid NOT NULL,
  member_id   uuid NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('health_info', 'ranking_display', 'push_notification')),
  text_version text NOT NULL,                -- 동의 문구 버전 (lib/consent-copy.ts 상수와 일치)
  method      text NOT NULL CHECK (method IN ('in_person_tablet', 'member_link')),
  granted_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at  timestamptz,
  CONSTRAINT member_consents_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX member_consents_active_key
  ON public.member_consents (member_id, kind) WHERE revoked_at IS NULL;

CREATE TABLE public.member_assessments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id      uuid NOT NULL,
  member_id       uuid NOT NULL,
  lesson_id       uuid REFERENCES public.lessons(id) ON DELETE SET NULL,  -- 방문 수업 연결
  consent_id      uuid NOT NULL REFERENCES public.member_consents(id),     -- health_info 동의 없으면 저장 불가
  -- 회원이 말한 불편함 (회원 표현 그대로, 진단명 금지)
  concern_areas   text[] NOT NULL DEFAULT '{}',          -- '허리','무릎','어깨','목','발/발목','고관절'
  concern_quote   text NOT NULL DEFAULT '' CHECK (char_length(concern_quote) <= 300),
  discomfort_level smallint CHECK (discomfort_level BETWEEN 0 AND 10),     -- 기존 제출 척도와 동일
  -- 원장 관찰 (움직임·자세 관찰만)
  observations    jsonb NOT NULL DEFAULT '[]'
                  CHECK (jsonb_typeof(observations) = 'array' AND jsonb_array_length(observations) <= 10),
                  -- [{ "area":"발/발목", "finding":"선 자세에서 발 안쪽 아치가 낮아 보임" }]
  movement_focus  text[] NOT NULL DEFAULT '{}',          -- 'activate','strengthen','stretch' 방향
  member_why_text text NOT NULL DEFAULT '' CHECK (char_length(member_why_text) <= 600),  -- 회원 공개
  private_note    text NOT NULL DEFAULT '' CHECK (char_length(private_note) <= 2000),    -- 강사 전용, 공개 DTO 금지
  referral_advised boolean NOT NULL DEFAULT false,       -- 위험 신호 체크 → 의료기관 상담 권유 여부
  supersedes_id   uuid UNIQUE REFERENCES public.member_assessments(id),  -- 정정은 새 행
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_assessments_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT member_assessments_id_trainer_key UNIQUE (id, trainer_id)
);
```

- 공개용(`member_why_text`)과 강사 전용(`private_note`)을 **컬럼 단위로 분리**해, 공개 RPC가 실수로 메모 원문을 내보낼 수 없게 한다(`open_milestone_report`가 메모를 빼는 원칙과 같음).
- 정정은 UPDATE가 아니라 `supersedes_id` 새 행(`member_progress_observations`의 정정 lineage 패턴).
- RPC: `record_member_assessment(p_request_id, p_member_id, p_lesson_id, p_payload jsonb)` — 활성 `health_info` 동의가 없으면 `consent_required` 반환.

#### (3) 등록(배정)과 프로그램 패스

```sql
CREATE TABLE public.program_enrollments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id        uuid NOT NULL,
  member_id         uuid NOT NULL,
  program_id        uuid,                                  -- 템플릿 삭제돼도 등록은 유지
  assessment_id     uuid,
  program_snapshot  jsonb NOT NULL,                        -- 등록 시점 주차·동작·Why 동결
  snapshot_hash     text NOT NULL CHECK (snapshot_hash ~ '^[0-9a-f]{64}$'),
  duration_weeks    smallint NOT NULL CHECK (duration_weeks BETWEEN 1 AND 12),
  start_date        date NOT NULL,                         -- Asia/Seoul 기준 날짜
  practice_days     smallint NOT NULL DEFAULT 31 CHECK (practice_days BETWEEN 1 AND 127), -- 월=1…일=64 비트마스크
  reminder_time     time,                                  -- 회원이 고른 알림 시각
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
  pass_token_hash   bytea NOT NULL UNIQUE CHECK (octet_length(pass_token_hash) = 32),
  pass_expires_at   timestamptz NOT NULL,                  -- start_date + duration_weeks + 14일
  pass_revoked_at   timestamptz,
  credit_entry_id   uuid,                                  -- 발급권 차감 원장 행 (§6)
  display_nickname  text CHECK (display_nickname IS NULL OR display_nickname ~ '^[가-힣A-Za-z0-9]{1,8}$'),
  ranking_opt_in    boolean NOT NULL DEFAULT false,        -- 2단계
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_enrollments_member_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE,
  CONSTRAINT program_enrollments_program_owner_fk FOREIGN KEY (program_id, trainer_id)
    REFERENCES public.care_programs (id, trainer_id) ON DELETE SET NULL (program_id),
  CONSTRAINT program_enrollments_assessment_owner_fk FOREIGN KEY (assessment_id, trainer_id)
    REFERENCES public.member_assessments (id, trainer_id) ON DELETE SET NULL (assessment_id),
  CONSTRAINT program_enrollments_id_trainer_key UNIQUE (id, trainer_id)
);
-- 한 회원에게 동시에 진행 중인 프로그램은 1개 (UX 단순화, 4060 혼란 방지)
CREATE UNIQUE INDEX program_enrollments_one_active
  ON public.program_enrollments (member_id) WHERE status IN ('active', 'paused');

-- 기존 homework 확장: 주차 숙제 표시 (nullable, 기존 행 영향 없음)
ALTER TABLE public.homework
  ADD COLUMN enrollment_id uuid,
  ADD COLUMN program_week smallint CHECK (program_week BETWEEN 1 AND 12),
  ADD CONSTRAINT homework_enrollment_week_pair CHECK ((enrollment_id IS NULL) = (program_week IS NULL)),
  ADD CONSTRAINT homework_enrollment_owner_fk FOREIGN KEY (enrollment_id, trainer_id)
    REFERENCES public.program_enrollments (id, trainer_id) ON DELETE CASCADE;
CREATE UNIQUE INDEX homework_enrollment_week_key
  ON public.homework (enrollment_id, program_week) WHERE enrollment_id IS NOT NULL;
```

> `ON DELETE SET NULL (column)` 구문은 PostgreSQL 15 이상이다. Supabase는 15+이므로 사용 가능하지만, 테스트용 PGlite 버전에서 지원하는지 먼저 확인하고, 안 되면 `program_id`를 단일 FK + RPC 소유권 검사로 대체한다.

**`create_program_enrollment(p_request_id, p_member_id, p_program_id, p_assessment_id, p_pass_token_hash bytea, p_start_date, p_practice_days, p_hw_token text)`** — 한 트랜잭션에서:

1. `enrollment_requests(trainer_id, request_id)` 선점(같은 payload면 같은 receipt, 다르면 `request_payload_conflict`).
2. 회원·프로그램·평가 소유권 `FOR SHARE` 잠금, 프로그램 `published` 확인.
3. **발급권 1장 차감**(`trainer_credit_ledger`에 -1 행, 잔액 부족 시 `insufficient_credits`) — §6.
4. 프로그램 스냅샷 동결 + SHA-256.
5. 1주차 `homework` + `homework_items` 생성(`enrollment_id`, `program_week = 1`, `assignment_purpose = 'routine'`, `status = 'sent'`).
6. 원문 패스 토큰은 **서버가 생성하지 않고 저장도 하지 않는다**. Server Action이 `crypto.randomBytes(32).toString('base64url')`로 만들고 해시만 RPC로 넘긴 뒤, 원문은 응답 화면의 카톡 문장에만 한 번 쓴다(ADR §7: "브라우저/서버 요청 메모리에서만 원문 보유").

전부 성공하거나 전부 롤백 → **"발급권은 빠졌는데 등록이 없다"가 불가능**.

**패스 회수·재발급** `reissue_program_pass(p_enrollment_id, p_new_hash)`: 행 잠금 → 이전 해시 교체 → 이전 링크 즉시 무효. 회원이 폰을 바꿔 링크를 잃었을 때 원장이 쓴다.

#### (4) 주차 숙제 생성 — Lazy materialization (Cron 0회)

`open_program_pass(p_token text)` (anon 실행, VOLATILE):

1. `extensions.digest(p_token, 'sha256')`로 해시 → `program_enrollments` 조회 → 회수·만료·`cancelled` 판정(없는/만료/회수는 같은 제한 안내 — ADR §7).
2. `current_week = least(duration_weeks, floor((today_kst - start_date) / 7) + 1)`.
3. 해당 주차 `homework`가 없으면 **이 자리에서 스냅샷을 복사해 생성** (`homework_enrollment_week_key` UNIQUE + `ON CONFLICT DO NOTHING`으로 동시 열기에도 1건).
4. 최소 DTO 반환:

```jsonc
{
  "success": true,
  "pass": { "status": "active", "week": 2, "weeks": 4, "today": "2026-12-03", "is_practice_day": true },
  "member": { "display_name": "김OO" },                  // members.name. 전화번호·trainer_id 제외
  "program": { "title": "발 아치부터 잡는 허리 편한 4주", "week_title": "아치 깨우기", "week_why": "…" },
  "why_card": { "concern": "허리 아래쪽 뻐근함", "observations": ["…"], "message": "…" }, // member_why_text만
  "homework": { "id": "…", "items": [ /* open_homework 와 같은 item 모양 */ ] },
  "media": [ { "title": "…", "url": "https://youtu.be/…" } ],
  "today_checkin": null,                                  // 오늘 이미 했으면 결과
  "streak": { "current": 6, "longest": 9, "points_week": 180, "points_total": 1240 },
  "reminder_time": "20:00"
}
```

- 이전 주차 숙제와 다른 회원 데이터는 반환하지 않는다. `private_note`는 SELECT 자체를 하지 않는다.
- 크론이 필요 없으므로 Vercel Hobby의 "하루 1회 cron" 제한과 무관하다. 회원이 한 번도 안 열면 숙제도 안 생겨 DB 행이 늘지 않는다.

#### (5) 일일 체크인·점수·스트릭

```sql
CREATE TABLE public.program_checkins (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id      uuid NOT NULL REFERENCES public.program_enrollments(id) ON DELETE CASCADE,
  homework_id        uuid NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  practice_date      date NOT NULL,                              -- 서버가 계산한 KST 날짜 (클라이언트 값 불신)
  completed_item_ids uuid[] NOT NULL DEFAULT '{}',
  result             text NOT NULL CHECK (result IN ('complete', 'partial', 'cant')),
  discomfort_level   smallint CHECK (discomfort_level BETWEEN 0 AND 10),
  note               text CHECK (note IS NULL OR char_length(note) <= 500),
  via_voice_coach    boolean NOT NULL DEFAULT false,
  request_id         uuid NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT program_checkins_one_per_day UNIQUE (enrollment_id, practice_date),
  CONSTRAINT program_checkins_request_key UNIQUE (enrollment_id, request_id)
);

CREATE TABLE public.point_events (          -- 추가만 하는 원장. 합계의 원천
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.program_enrollments(id) ON DELETE CASCADE,
  checkin_id    uuid REFERENCES public.program_checkins(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('logged', 'completed', 'streak_7', 'streak_28', 'week_done')),
  points        smallint NOT NULL CHECK (points BETWEEN 0 AND 200),
  awarded_on    date NOT NULL,
  CONSTRAINT point_events_once UNIQUE (enrollment_id, kind, awarded_on)
);

CREATE TABLE public.enrollment_streaks (    -- 읽기용 캐시. rebuild 함수로 언제든 재계산 가능
  enrollment_id      uuid PRIMARY KEY REFERENCES public.program_enrollments(id) ON DELETE CASCADE,
  trainer_id         uuid NOT NULL,
  current_streak     integer NOT NULL DEFAULT 0,
  longest_streak     integer NOT NULL DEFAULT 0,
  last_practice_date date,
  points_total       integer NOT NULL DEFAULT 0,
  week_start         date,                    -- KST 월요일
  points_week        integer NOT NULL DEFAULT 0,
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enrollment_streaks_rank_idx ON public.enrollment_streaks (trainer_id, week_start, points_week DESC);
```

**`submit_program_checkin(p_token, p_completed_item_ids uuid[], p_discomfort_level int, p_note text, p_via_voice boolean, p_request_id uuid)`** — 한 트랜잭션:

1. 토큰 해시 → enrollment `FOR UPDATE` 잠금 → 유효성 재검사(멱등 재응답 전에도 검사 — 데이터 문서 §3).
2. `(enrollment_id, request_id)`가 이미 있으면 같은 결과 반환, payload 다르면 `request_payload_conflict`.
3. `practice_date = (now() AT TIME ZONE 'Asia/Seoul')::date`. 같은 날 다른 request면 `already_checked_in`(오늘 기록 보여 주기).
4. 완료 ID가 **이번 주 숙제의 동작인지** 검사(`homework_items_id_homework_key` 활용).
5. 체크인 INSERT → 점수 이벤트 INSERT(`ON CONFLICT DO NOTHING`) → 스트릭 캐시 UPDATE.
6. 기존 `homework_logs`에도 `complete/partial/cant` 1행을 남겨 **상담 큐(`lib/care-queue.ts`)·대시보드·마일스톤 리포트가 추가 코드 없이 진행 기록을 본다**.

**점수 규칙 (4060·안전 우선, 제안값)**

| 이벤트 | 점수 | 조건 |
| --- | --- | --- |
| `logged` | 10 | 결과와 상관없이 기록하면 지급 ("못했어요"도 10점) |
| `completed` | +20 | 필수 동작 전부 완료 **그리고** 불편함 ≤ 5 |
| `streak_7` / `streak_28` | +50 / +200 | 연속 달성 도달일에 1회 |
| `week_done` | +30 | 그 주 운동일 중 80% 이상 기록 |

- 불편함 6 이상이면 완료 보너스 없음 + 화면 문구 "무리하지 마세요. 원장님께 전달했어요." + 강사 상담 큐에 `discomfort_high` 이유 추가.
- 하루 최대 점수가 정해져 있어 반복 제출로 점수를 올릴 수 없다(UNIQUE가 보장).

**스트릭 규칙**

- 연속 일수는 **운동일(`practice_days`)만 센다.** 주 5일 프로그램이면 쉬는 날에 끊기지 않는다(듀오링고의 "스트릭 프리즈"를 일정으로 대신함).
- 늦은 기록 유예: 새벽 3시 전 기록은 전날로 인정할지 → **결정 필요**. 기본값은 유예 없음(규칙 단순).
- `rebuild_enrollment_streak(enrollment_id)`가 체크인으로부터 캐시를 재계산하므로 캐시가 틀어져도 복구 가능.

#### (6) 랭킹 (2단계, 동의 필수)

- `get_program_leaderboard(p_token)`: 같은 `trainer_id` 안에서 `ranking_opt_in = true`인 등록만, **별명 + 이번 주 점수 + 순위**만 반환. 상위 10명 + 내 순위. 실명·회원 ID·불편함·메모는 반환하지 않는다.
- 본인이 동의하지 않았으면 "내 순위"만 백분위로("이번 주 상위 30%") 보여 주고 목록은 숨긴다.
- **불변조건 영향:** 현재 데이터 문서 §4는 "토큰은 다른 회원 데이터 조회 권한을 부여하지 않는다"이다. 동의한 회원의 별명·점수를 노출하는 것은 이 조항의 명시적 예외이므로, 기준 문서 개정과 동의 문구 확정 전에는 구현하지 않는다.
- 센터 회원이 10명 미만이면 랭킹을 숨긴다(소수 집단에서 별명으로 개인 식별 가능).

#### (7) RLS 요약표

| 테이블 | anon | authenticated(강사) | 쓰기 경로 |
| --- | --- | --- | --- |
| `care_programs`, `care_program_weeks`, `care_program_week_items`, `care_program_media` | 없음 | SELECT own | `save_care_program`, `archive_care_program` |
| `member_consents` | 없음 | SELECT own | `record_member_consent`(강사), `grant_consent_via_pass`(회원 패스) |
| `member_assessments` | 없음 | SELECT own | `record_member_assessment` |
| `program_enrollments` | 없음 | SELECT own (단, `pass_token_hash` 컬럼은 `REVOKE SELECT (pass_token_hash)` 로 강사에게도 숨김) | `create_program_enrollment`, `reissue_program_pass`, `set_enrollment_status` |
| `enrollment_requests` | 없음 | 없음 | RPC 내부 |
| `program_checkins`, `point_events`, `enrollment_streaks` | 없음 | SELECT own (enrollment 경유 EXISTS 또는 `trainer_id` 컬럼) | `submit_program_checkin` |
| `trainer_credit_ledger`, `trainer_subscriptions` | 없음 | SELECT own | **service_role 전용**(관리자 스크립트/결제 웹훅). 차감만 `create_program_enrollment` 내부 |
| `offline_sales` | 없음 | SELECT own | `record_offline_sale` |
| `push_subscriptions`, `notification_jobs` | 없음 | 없음 | 패스 RPC / Edge Function(service_role) |

공개(anon) RPC는 4개로 제한: `open_program_pass`, `submit_program_checkin`, `set_pass_preferences`(알림 시각·별명·랭킹 동의), `get_program_leaderboard`(2단계). 기존 `open_homework`/`submit_homework_feedback_v2`는 그대로.

### 3.5 무료 티어(0원) 영향 추정

추정치이며 실측 아님. 가정: 센터 10곳 × 프로그램 회원 30명 = 300명, 매일 1회 열기·1회 체크인.

| 자원 | 무료 한도 | 신규 사용량(월) | 판단 |
| --- | --- | --- | --- |
| Supabase DB | 500MB | 체크인 9,000행 + 점수 ~15,000행 + 주차 숙제·동작 ~6,000행 ≈ 5MB 미만 | 여유 |
| Supabase Egress | 5GB | `open_program_pass` DTO ~5KB × 9,000 = 45MB | 여유 |
| Vercel Function 호출 | 100만 | `/h/*` SSR + Server Action ≈ 2만 | 여유 |
| Vercel 데이터 전송 | 100GB | 운동 GIF는 GitHub raw 직접 로드(현행 유지), 영상은 YouTube | 영향 없음 |
| Edge Functions(2단계) | 50만 호출 | 푸시 발송 9,000 | 여유 |
| Supabase Storage | 1GB | 사용 안 함(영상 외부 링크) | 0 |

지켜야 할 것:
- `/h/*`는 계속 `force-dynamic` + `no-store`(만료·회수 반영). 대신 **RPC 1회로 화면 전체를 그린다**(왕복 1회).
- 강사 화면 읽기는 Server Component에서 필요한 컬럼만 SELECT(`homework_logs(*)` 전체 조회로 Egress가 새던 사례 재발 방지).
- `master-db.ts`는 지금처럼 클라이언트 lazy 검색. 1,334종을 DB에 넣거나 서버에서 매번 읽지 않는다.
- 랭킹은 `enrollment_streaks_rank_idx`로 LIMIT 10. 매 요청 전체 집계하지 않는다.

---

## 4. 원장 플로우 (`/app/*`)

### 4.1 라우트 맵

| 경로 | 종류 | 역할 |
| --- | --- | --- |
| `app/app/programs/page.tsx` | Server Component | 내 프로그램 목록(상태·진행 회원 수·발급권 잔액) |
| `app/app/programs/new/page.tsx` | Server Component + 클라이언트 빌더 | 템플릿 생성. 시작용 예시 3종 제공 |
| `app/app/programs/[id]/page.tsx` | Server Component | 편집(새 버전 저장), 진행 회원 목록 |
| `app/app/members/[id]/assessment/new/page.tsx` | Server Component + 폼 | 방문 평가 기록 → 추천 프로그램 → 원클릭 배정 |
| `app/app/members/[id]/page.tsx` (기존) | 기존 클라이언트 페이지 | "프로그램" 패널 추가: 주차 진행, 체크인 달력, 불편함 추이 |
| `app/app/session/[memberId]/page.tsx` (기존) | 기존 | 수업 화면에 "평가 기록하기" 진입 버튼 |
| `app/app/billing/page.tsx` | Server Component | 구독 상태, 발급권 원장, 현장 결제 기록 |
| `components/TrainerNav.tsx` (기존) | 수정 | 탭 `프로그램` 추가 (홈·스케줄·회원·상담 큐·**프로그램**) |
| `app/actions/programs.ts`, `app/actions/enrollments.ts`, `app/actions/assessments.ts` | Server Actions | 모든 쓰기. Zod 검증 → RPC |
| `lib/program-server.ts` | 서버 전용 읽기 | Server Component용 조회(`import 'server-only'`) |
| `lib/program-schemas.ts` | Zod 스키마 | 클라이언트·서버 공용 |
| `stores/program-builder-store.ts` | Zustand | 빌더 초안(주차·동작 편집 중 상태)만. 저장된 프로그램은 넣지 않음 |

기존 회원 상세(`app/app/members/[id]/page.tsx`)는 `useEffect` + `lib/db.ts`로 클라이언트에서 읽는 구 패턴이다. 신규 화면은 이 패턴을 따르지 않고 **Server Component 읽기 + Server Action 쓰기**로 만든다. 클라이언트 상호작용이 많은 패널(체크인 달력 새로고침 등)만 `useScheduleBoard.ts`처럼 TanStack Query로 감싼다.

### 4.2 템플릿 빌더 (온라인 강의/커리큘럼)

```
┌ 프로그램 만들기 ─────────────────────────────┐
│ 종류  (●) 방문 케어 + 홈 프로그램  ( ) 온라인 강의  │
│ 이름  발 아치부터 잡는 허리 편한 4주                │
│ 기간  [4주]   주 [5]일   표시 가격 [120,000]원     │
│ 관련 부위  [발/발목] [허리/코어]                    │
├ 1주차: 아치 깨우기 ───────────────────────────┤
│ 이번 주 이유(회원에게 보임) [ ……………… ]            │
│ ▸ 깨우기   단족 운동 3×10(5초 유지)  [변경][삭제]   │
│ ▸ 강화     글루트 브릿지 3×15                       │
│ ▸ 늘리기   종아리 벽 스트레칭 3×30초                 │
│ [+ 동작 추가]  ← QuickAssignDrawer 검색 재사용     │
│ 영상(선택) [ https://youtu.be/… ]                  │
├ [1주차 복사해서 2주차 만들기]  ──────────────────┤
│ [임시 저장]                       [게시하기]        │
└────────────────────────────────────────────┘
```

- 동작 검색은 `components/homework/QuickAssignDrawer.tsx`의 master-db 검색 훅을 `useExerciseSearch`로 분리해 재사용(1,334종, 로딩 전 34종 폴백 그대로).
- 블록(`activate/strengthen/stretch`)은 요청 예시 "발 아치 강화 + 허리 펴는 운동 + 스트레칭 세트"를 그대로 표현한다. 회원 화면에서는 "깨우기 → 힘 기르기 → 늘리기" 순서로 묶어 보인다.
- 시작용 예시 3종(예: 발 아치·허리, 라운드숄더·목, 고관절·무릎)은 `lib/program-presets.ts` 상수. 기존 `PRESET_ITEMS`(`app/actions/homework.ts`)의 동작을 재사용하되 문구는 §7 기준으로 다시 쓴다.

### 4.3 방문 평가 → 원클릭 배정

```
[수업 화면 /app/session/:memberId] ─ "평가 기록하기" ─▶ [평가 폼]
  ① 동의 확인: 건강정보 수집 동의 (없으면 태블릿에서 회원이 직접 체크)  ← 필수 게이트
  ② 회원이 말한 불편함: 부위 칩 + "회원 표현 그대로" 한 줄 + 불편함 0~10
  ③ 위험 신호 체크(예/아니오): 다리 저림·감각 저하 / 밤에 심해짐 / 최근 넘어짐·사고 / 원인 모를 체중 감소
       → 하나라도 '예'면: "의료기관 상담을 먼저 권해 주세요" 안내 + referral_advised=true, 배정은 가능하되 경고 표시
  ④ 움직임 관찰 칩(+직접 입력): "선 자세 발 안쪽 아치 낮음", "한 발 서기 시 골반 기울어짐" …
  ⑤ 운동 방향 체크: [깨우기] [힘 기르기] [늘리기]
  ⑥ 회원에게 보일 Why 문장 — 관찰·방향으로 규칙 기반 초안 자동 생성 → 원장 수정
  ⑦ 추천 프로그램 (focus_tags ∩ concern_areas 매칭, 최근 사용 순) → [이 프로그램으로 시작]
       시작일 [오늘] 운동 요일 [월~금] → 발급권 1장 사용 확인 → 완료
  ⑧ 결과 화면: 카톡 문장 + 패스 링크 복사 (lib/kakao-share.ts 재사용) + .ics 알림 등록 링크 안내
```

- 6번 Why 초안: 1단계는 `lib/homework-why.ts`와 같은 규칙 기반 템플릿(외부 호출 0). 3단계에 AI 초안을 붙일 때만 Edge Function 사용(§4.6).
- 7번의 원자성: 발급권 차감 + 등록 + 1주차 숙제가 한 RPC(§3.4 (3)).

**Pre-Implementation 체크리스트 — 원클릭 배정**

1. Zod
```ts
export const createEnrollmentInputSchema = z.object({
  requestId: z.uuid(),
  memberId: z.uuid(),
  programId: z.uuid(),
  assessmentId: z.uuid().nullable(),
  startDate: z.iso.date(),                       // KST 기준 YYYY-MM-DD
  practiceDays: z.number().int().min(1).max(127),
});
export const createEnrollmentResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), enrollmentId: z.uuid(), passUrl: z.url(), shareText: z.string() }),
  z.object({ ok: z.literal(false), reason: z.enum([
    "unauthorized", "member_not_found", "program_not_published", "already_active",
    "insufficient_credits", "consent_required", "request_payload_conflict", "unavailable",
  ]), message: z.string() }),
]);
```
2. 오류 흐름: `insufficient_credits` → 결제/발급권 화면 링크가 있는 다이얼로그. `already_active` → 진행 중 프로그램으로 이동 버튼. 네트워크 실패 → 같은 `requestId`로 재시도 버튼(이중 차감 없음). Server Action은 운영 빌드에서 throw 메시지가 가려지므로 기존 `AssignHomeworkResult`처럼 **값으로 실패를 반환**.
3. 낙관적 업데이트: 하지 않는다. 돈(발급권)이 걸린 작업은 서버 확정 후 표시. 버튼은 `useTransition` pending 상태로 잠근다.

### 4.4 10초 출제와의 공존

- `QuickAssignDrawer`·`assignHomeworkAction`은 변경하지 않는다. 일회성 숙제는 계속 `/h/<24hex>` 별도 링크.
- 프로그램 진행 중인 회원을 고르면 드로어 상단에 배지 "프로그램 진행 중 · 2/4주"와 안내 "프로그램 링크는 그대로 둡니다. 이 숙제는 별도 링크로 나갑니다."
- 대시보드(`app/app/page.tsx`)·상담 큐(`lib/care-queue.ts`)에 이유 추가:
  - `program_inactive`: 운동일 기준 3일 연속 미기록
  - `discomfort_high`: 최근 체크인 불편함 ≥ 6
  - `program_ending`: 종료 7일 전(재등록 상담 시점 — 기존 `CONSULTATION_REMAINING_SESSIONS`와 같은 목적)
- 브리핑(`lib/briefing/rules.ts`)에 "지난 방문 이후 체크인 N/M일, 평균 불편함 x→y" 한 줄 추가.

### 4.5 회원 상세 "프로그램" 패널

- 주차 진행 바, 운동일 달력(완료·일부·못함·미기록 4색), 불편함 추이(최근 14회), 평가 기록 이력(정정 lineage 표시), [패스 링크 다시 보내기] [링크 재발급] [일시정지/종료].
- 데이터: `lib/program-server.ts#getEnrollmentOverview(memberId)` — 필요한 컬럼만, 체크인은 최근 60행.

### 4.6 AI 보조 (3단계, 선택)

- 위치: `supabase/functions/draft-why/index.ts`(Edge Function). Gemini/OpenAI 키는 Edge Function secret에만 둔다.
- 입력은 **식별정보를 뺀** 관찰 칩·방향·부위만(이름·연락처·메모 원문 전송 금지). Zod로 입출력 검증, 강사당 일 30회 제한(`ai_usage` 테이블 카운터), 출력은 §7 금지어 필터 통과 후 초안으로만 표시.
- Next.js에서 AI API를 직접 부르지 않는다.

---

## 5. 회원 플로우 (`/h/[token]`)

### 5.1 토큰 분기 (같은 URL, 로그인 없음)

```ts
// app/h/[token]/page.tsx (변경안 요지)
const HOMEWORK_TOKEN = /^[0-9a-f]{24}$/;          // 기존 assignHomeworkAction 발급 형식
const PASS_TOKEN = /^[A-Za-z0-9_-]{43}$/;         // ADR §7: 32바이트 base64url

if (PASS_TOKEN.test(token)) return <ProgramPassPage token={token} />;   // open_program_pass 1회
// 그 외(24hex, demo-token)는 기존 경로 그대로
```

- `middleware.ts`의 공개 경로(`/h/*`) 즉시 통과 → Auth 호출 0회 유지.
- 형식이 겹치지 않아 DB 조회 1회로 끝난다. 데모용 `PUBLIC_DEMO_TOKENS`에 `demo-pass` 샘플을 추가해 `/demo`에서 체험 가능하게 한다.
- `metadata.robots noindex`, `force-dynamic` 유지. `Referrer-Policy: no-referrer`를 `/h/*`에 헤더로 추가 권장(YouTube 링크 클릭 시 패스 URL 유출 방지).

### 5.2 화면 구성 (4060 기준)

```
┌──────────────────────────────┐
│ 김OO 님 · 2주차 / 4주            │
│ 🔥 6일 연속   이번 주 180점        │  ← 큰 숫자, 56px 이상
├──────────────────────────────┤
│ [왜 이 운동을 하나요?]  ▾          │  ← Why 카드 (접힘 기본, 첫 방문만 펼침)
│  불편한 곳: 허리 아래쪽 뻐근함       │
│  원장님이 본 것: 서 있을 때 발 안쪽   │
│   아치가 낮아 보였어요               │
│  그래서: 발 → 엉덩이 → 허리 순서로   │
│   힘을 길러요                       │
│  ⓘ 운동 지도를 위한 관찰이며 의학적   │
│    진단이 아닙니다                   │
├──────────────────────────────┤
│ 오늘의 운동 (약 12분)              │
│  1 깨우기  단족 운동     ▶ GIF      │  ← 기존 ExerciseCard 재사용
│  2 힘 기르기 글루트 브릿지            │
│  3 늘리기  종아리 스트레칭            │
│ [ 🔊 음성 코치와 같이 하기 ]          │  ← 기존 VoiceCoachSession
│ [ 이번 주 영상 보기 (8분) ]           │
├──────────────────────────────┤
│ 오늘 어떠셨어요?                    │
│ [ 다 했어요 ] [ 조금 했어요 ] [ 못 했어요 ] │ ← 64px 터치
│ 불편함 0 1 2 … 10 (선택)            │
│ [ 기록하기 ]                        │
├──────────────────────────────┤
│ 알림 받기: 매일 [오후 8:00] [달력에 등록] │
└──────────────────────────────┘
```

- 기록 후 화면: 불꽃 애니메이션(`motion`, transform/opacity만, `prefers-reduced-motion` 존중 — 기존 aba1cc4 기준), "+10점 · 7일 연속까지 1일!" 진동(`lib/kakao-share.ts#vibrate`).
- 운동일이 아닌 날: "오늘은 쉬는 날이에요. 연속 기록은 유지됩니다." + 가벼운 선택 운동만.
- 이미 기록한 날: 결과 표시 + "내일 다시 만나요". 다시 제출 버튼 없음(UNIQUE 하루 1회).
- 접근성: 본문 18px 이상, 대비 4.5:1, 숫자·버튼 문구는 한글("XP" 대신 "점수", "스트릭" 대신 "연속").
- 디자인 토큰: 현재 회원 화면은 `#0F172A` 다크 배경, 강사 화면은 `app/globals.css`의 `--ui-*` 토큰. 신규 컴포넌트는 하드코딩 색 대신 이 토큰을 쓰고, 회원 화면용 토큰이 따로 없으므로 구현 전에 회원 화면 토큰 세트를 `globals.css`에 정의한다.

### 5.3 음성 코치 연결

- `VoiceCoachSession` 종료 요약(`VoiceCoachSummary`: 마친 동작·세트)을 체크인 기본값으로 채운다. 회원은 "기록하기"만 누르면 된다. `via_voice_coach = true`로 저장해 음성 코치 사용률을 지표로 볼 수 있다.
- 백그라운드 오디오·화면 잠금 지속은 여전히 보장 범위 밖(기준 문서 유지).

### 5.4 체크인 Pre-Implementation 체크리스트

1. Zod
```ts
export const programCheckinInputSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  requestId: z.uuid(),
  completedItemIds: z.array(z.uuid()).max(20),
  discomfortLevel: z.number().int().min(0).max(10).nullable(),
  note: z.string().trim().max(500).nullable(),
  viaVoiceCoach: z.boolean(),
});
export const programCheckinResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), result: z.enum(["complete", "partial", "cant"]),
    pointsAwarded: z.number().int(), streak: z.object({ current: z.number().int(), longest: z.number().int() }),
    alreadyCheckedIn: z.boolean() }),
  z.object({ ok: z.literal(false), reason: z.enum(["expired", "revoked", "not_found",
    "invalid_items", "request_payload_conflict", "unavailable"]), retryable: z.boolean(), message: z.string() }),
]);
```
2. 오류 흐름: 네트워크 실패 → 입력값을 `sessionStorage`에 보관(기존 `lib/homework-submission-draft.ts` 패턴, try/catch) + "저장되지 않았어요. 다시 누르면 그대로 보냅니다"(같은 `requestId`). 만료·회수 → 원장에게 새 링크를 요청하라는 전면 안내. 이미 기록 → 오류가 아니라 오늘 결과 화면.
3. 낙관적 업데이트: 버튼을 누르는 즉시 불꽃 숫자 +1과 애니메이션(React 19 `useOptimistic`), 서버 응답의 실제 점수로 교체. 실패하면 원래 숫자로 되돌리고 재시도 배너. 회원 화면은 RSC로 첫 화면을 그리고 쓰기는 Server Action 하나뿐이라 TanStack Query 캐시를 두지 않는다(서버 상태를 Zustand에 복제하지 않는다는 원칙 유지).

### 5.5 알림 설계

| 채널 | 동작 조건 | 비용 | 4060 도달 | 단계 |
| --- | --- | --- | --- | --- |
| **캘린더 반복 알림(.ics)** | `/h/[token]/calendar.ics` Route Handler가 `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,…` + `VALARM` + 패스 링크를 담은 파일 응답. 휴대폰 기본 캘린더가 매일 알림 | 0원 | 높음(설치·권한 불필요). 단 카톡 인앱 브라우저에서 다운로드가 막힐 수 있어 "기본 브라우저로 열기" 안내 필요 → 실기기 검증 필수 | 1 |
| **원장 수동 리마인드** | 상담 큐 `program_inactive` 회원 목록에서 "리마인드 문장 복사" | 0원 | 높음 | 1 |
| **Web Push** | 서비스 워커 + PWA manifest. Android Chrome은 동작, iOS는 16.4+에서 **홈 화면에 추가한 경우만**, 카카오톡 인앱 브라우저는 불가 | 0원(Edge Function 무료 한도 내) | 낮음~중간 | 2 |
| **카카오 알림톡** | 카카오 비즈니스 채널 + 발송대행사 계약 + 템플릿 심사. 정보성 메시지만 가능 | 건당 과금(대행사별 상이, 계약 시 확인) → 0원 원칙과 충돌 | 가장 높음 | 3 (발급권에 포함하거나 별도 과금) |

- `.ics`의 `UID`는 등록 ID 기반, 패스 토큰은 `DESCRIPTION`에만 넣는다. 응답은 `no-store`, 서버 로그에 원문 경로를 남기지 않는다(ADR §7).
- 2단계 발송 파이프라인: Supabase `pg_cron`(무료 플랜 사용 가능)이 15분마다 `notification_jobs`를 생성(`UNIQUE(enrollment_id, scheduled_date, channel)`로 하루 1건) → `pg_net`으로 Edge Function `send-reminders` 호출 → VAPID 키는 Edge secret → 오늘 이미 체크인했으면 발송 생략. Vercel Cron(Hobby 하루 1회)은 쓰지 않는다.
- 알림 문구는 정보성만: "오늘의 운동 시간이에요. 3분이면 됩니다." 광고성(할인·재등록 권유)은 넣지 않는다(알림톡 정책·정보통신망법 광고 전송 규정).

---

## 6. 수익화 구조

### 6.1 돈의 흐름 비교

```
[1단계: 현장 결제 + 플랫폼 구독/발급권]
 회원 ──(카드단말기/계좌이체 12만 원)──▶ 원장           ← 플랫폼 개입 없음
 원장 ──(월 구독 + 발급권 묶음)─────────▶ 플랫폼       ← 플랫폼 매출은 여기만

[2단계: 인앱 결제 + 수수료]
 회원 ──(링크에서 결제 12만 원)──▶ PG ──(정산, 수수료 차감)──▶ 원장
                                      └──(플랫폼 수수료)──▶ 플랫폼
```

| 항목 | 1단계 구독 + 발급권 | 2단계 인앱 결제 + 수수료 |
| --- | --- | --- |
| 플랫폼 매출원 | 원장 구독료, 발급권(등록 1건 = 1장) | 거래액 대비 수수료(+구독) |
| 법적 지위 | 원장 대상 SaaS 판매자 | 통신판매중개자(전자상거래법상 신원정보 제공·고지 의무), 정산 구조에 따라 전자금융거래법상 PG 등록 이슈 → PG사의 오픈마켓/지급대행 상품 사용이 현실적 |
| 회원 환불·분쟁 | 원장-회원 사이 (플랫폼 무관) | 플랫폼이 중개 고지·분쟁 창구 책임 일부 부담. 피트니스 중도해지 환불 기준 적용 이슈 |
| 세금 | 플랫폼→원장 세금계산서/현금영수증 | 정산 내역·원천 처리 복잡도 상승 |
| 개발 공수 | 작음(원장 1명 결제, 수동도 가능) | 큼(주문·결제·웹훅·환불·정산 대사·통장 검증) |
| 원장 저항 | "어차피 현장에서 받는다" → 낮음 | 수수료 거부감, 기존 카드단말기 정산 이중화 |
| 측정 가능한 지표 | 발급권 사용 수 = 실제 판매 수의 근사치 | 정확한 GMV |
| 권장 | **먼저 한다** | 1단계에서 발급권 사용량이 검증된 뒤 검토 |

### 6.2 1단계 상세 — 구독 + 발급권 (가격은 모두 가설)

| 플랜 | 월 요금(가설) | 포함 | 비고 |
| --- | --- | --- | --- |
| 무료 | 0원 | 일반 숙제 무제한, 프로그램 템플릿 1개, 발급권 월 2장 | 첫 10개 센터 무료 도입 목표와 충돌 없음 |
| 스탠다드 | 2~3만 원 | 템플릿 무제한, 발급권 월 10장, 체크인 리포트 | |
| 추가 발급권 | 장당 3,000~5,000원 | 등록 1건 | 판매가 10~15만 원의 2~5% 수준 |

- **발급권을 등록 시점에 차감**하는 이유: 플랫폼 가치(4주 홈 관리·스트릭·리포트)가 등록 단위로 발생하고, 원장이 현장에서 받은 금액을 플랫폼이 몰라도 과금이 된다. 회원이 결제하지 않은 무료 체험 등록에도 쓰이므로 "판매 건수"와 같지는 않다.
- 결제 수단: 초기(무료 10센터 기간)는 **수동 입금 + 관리자 스크립트로 발급권 지급**(service_role로 `trainer_credit_ledger`에 +N). 유료 전환 시 PG 정기결제(빌링키) → 웹훅 Route Handler(`app/api/billing/webhook/route.ts` — 외부 시스템 호출이라 Server Action이 아니라 Route Handler가 맞음) → 서명 검증 → 원장 지급.
- 원장 데이터 모델:

```sql
CREATE TABLE public.trainer_credit_ledger (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta       integer NOT NULL CHECK (delta <> 0 AND delta BETWEEN -1000 AND 1000),
  reason      text NOT NULL CHECK (reason IN ('plan_grant', 'purchase', 'manual_grant', 'enrollment', 'refund', 'expire')),
  ref_id      uuid,                                   -- enrollment id / 결제 id
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trainer_credit_ledger_ref_once UNIQUE (trainer_id, reason, ref_id)
);
-- 잔액 = SUM(delta). 차감 시 trainer 단위 advisory lock(pg_advisory_xact_lock(hashtext(trainer_id::text)))으로 동시 등록 2건이 잔액 1장을 같이 쓰지 못하게 한다.

CREATE TABLE public.offline_sales (                  -- 원장 장부용. 결제 처리 아님
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id    uuid NOT NULL,
  member_id     uuid NOT NULL,
  enrollment_id uuid,
  amount_krw    integer NOT NULL CHECK (amount_krw BETWEEN 0 AND 10000000),
  method        text NOT NULL CHECK (method IN ('card_terminal', 'bank_transfer', 'cash', 'other')),
  paid_on       date NOT NULL,
  CONSTRAINT offline_sales_owner_fk FOREIGN KEY (member_id, trainer_id)
    REFERENCES public.members (id, trainer_id) ON DELETE CASCADE
);
```

- `profiles.is_pro`는 그대로 두되 기능 제한 판단에 쓰지 않고, `trainer_subscriptions(plan, period_start, period_end)`를 서버에서만 읽어 판단한다. 클라이언트가 바꿀 수 있는 값으로 기능을 열지 않는다.
- `offline_sales`는 원장이 "이번 달 프로그램 매출"을 보는 장부이자, 플랫폼이 **현장 결제 GMV를 추정**하는 유일한 데이터다(입력은 선택).

### 6.3 2단계 상세 — 인앱 결제 (현실적 구현 범위)

- 최소 범위: 원장별 "프로그램 결제 링크" 1종(단건 결제), 결제 완료 시 등록 자동 생성(발급권 대신 수수료). PG는 국내 PG의 정산대행/지급대행형 상품을 쓴다. 플랫폼이 회원 결제금을 직접 받아 나중에 원장에게 송금하는 구조는 쓰지 않는다(전자금융업 등록 이슈).
- 필요한 것: 사업자등록·통신판매업/통신판매중개 신고, 이용약관·환불 규정·개인정보 처리방침(결제정보), 원장 정산 계좌 실명 검증, 웹훅 멱등(`payment_events(provider_event_id UNIQUE)`), 환불 시 등록 취소·발급권 처리 규칙, 정산 대사 리포트.
- 예상 공수: 1인 기준 6~8주 + 법률·PG 심사 기간(외부 일정). 1단계 지표(월 발급권 사용 수, 유료 전환 원장 수)가 나오기 전에는 착수하지 않는 것을 권장.

### 6.4 지표 (기준 문서 지표 정의 방식에 맞춤, 합성·데모 제외)

| 지표 | 정의 | 상태 |
| --- | --- | --- |
| 프로그램 활성 센터율 | 무료 도입 센터 중 등록 1건 이상 | 검증 중(제안) |
| 7일 유지율 | 등록 후 첫 7일 운동일 중 4일 이상 체크인한 등록 비율 | 검증 중(제안) |
| 4주 완주율 | 종료된 등록 중 운동일 70% 이상 체크인 | 검증 중(제안) |
| 불편함 상승 비율 | 체크인 중 불편함 ≥ 6 비율, 그중 원장 확인 비율 | 안전 지표 |
| 발급권 사용/월 | 센터당 등록 수 | 매출 선행지표 |
| 프로그램 후 재등록 | 종료 후 30일 내 새 등록 또는 PT 패키지 재결제 | 장기 가설, 인과 아님 |

---

## 7. 의료법 리스크 회피 카피 가이드

> 법률 의견이 아니다. 출시 전 의료·헬스케어 분야 변호사 검토를 받는다.

### 7.1 리스크 지도

| 리스크 | 관련 규정 | 이 제품에서의 발생 지점 | 대응 |
| --- | --- | --- | --- |
| 무면허 의료행위 | 의료법 제27조 | "도수치료처럼" 척추·관절을 교정하는 수기 시술, "원인 진단" | 오프라인 세션 범위를 **움직임 관찰 + 운동 지도 + 보조 스트레칭**으로 정의. 원장 온보딩 자료에 "교정·시술 목적의 수기 행위는 범위 밖" 명시 |
| 비의료인 의료광고 | 의료법 제56조 | 랜딩·프로그램 소개·카톡 문장에 치료·재활·효과 보장 표현 | 금지어 목록 + 저장 시 경고(§7.3) |
| 안마 관련 | 의료법 제82조(안마사 자격) | 유료 "마사지·안마" 표현 | "마사지" 대신 "스트레칭 보조" |
| 건강정보 = 민감정보 | 개인정보보호법 제23조 | 불편함 부위·통증 점수·체형 관찰 | 별도 동의(`member_consents.health_info`), 최소 수집, 원장=처리자·플랫폼=수탁자 관계를 처리방침과 위탁계약에 반영 |
| 효과 과장 | 표시광고법 | "4주 만에 허리 통증 해결", "재등록률 OO% 상승" | 효과 수치 표기 금지. 재등록 효과는 기준 문서상 미입증 |

### 7.2 금지어 → 대체어

| 쓰지 않는다 | 대신 쓴다 | 예문 |
| --- | --- | --- |
| 도수치료, 시술, 교정 시술 | 1:1 움직임 케어 세션, 운동 지도 | "1:1 움직임 케어 + 4주 홈 프로그램" |
| 치료, 치유, 완치, 낫는다 | 관리, 운동, 습관 만들기 | "허리가 편한 움직임 습관 만들기" |
| 재활, 재활운동 | 기능 운동, 컨디셔닝, 바른 움직임 운동 | "기능 운동 4주" |
| 진단, 원인 파악, 원인 분석 | 움직임 관찰, 체형·움직임 체크 | "원장님이 관찰한 움직임" |
| 처방, 처방전 | 운동 계획, 맞춤 루틴, 운동 방향 | "이번 주 맞춤 루틴" |
| 교정(체형교정·거북목 교정) | 자세 습관 운동, 정렬 연습 | "목 정렬 연습" |
| 통증 완화·제거 보장 | 불편함을 기록하고 강도를 함께 조절 | "불편하면 기록해 주세요. 원장님이 강도를 조절합니다" |
| 환자 | 회원 | |
| L4·디스크·협착 등 진단명 | 회원 표현의 부위 | "허리 아래쪽 뻐근함(회원 표현)" |
| "원인은 발 아치 붕괴" | "서 있을 때 발 아치가 낮아 보여, 발부터 힘을 기르는 방향으로 운동합니다" | 인과 단정 대신 관찰 + 운동 방향 |

**Why 카드 고정 문구(모든 패스 화면 하단):**
"이 내용은 운동 지도를 위한 움직임 관찰이며 의학적 진단이 아닙니다. 다리 저림·감각 이상·밤에 심해지는 통증이 있거나 불편함이 계속 커지면 운동을 멈추고 의료기관 상담을 받아 주세요."

### 7.3 강제 장치

- `lib/copy-guard.ts`: 금지어 정규식 목록. 프로그램 제목·주차 Why·평가 `member_why_text` 저장 시 Server Action에서 검사 → 저장은 막지 않고 "의료 표현이 포함돼 있어요: '치료' → '관리'" 경고 후 원장 확인. AI 초안(3단계)은 필터 통과 전 노출 금지.
- 테스트: `tests/copy-guard.test.mjs`에 금지어·허용어 예문 케이스.

### 7.4 현재 코드에서 정리할 표현 (0단계 작업)

| 위치 | 현재 | 제안 |
| --- | --- | --- |
| `app/actions/homework.ts:50` (`round-shoulder-3` Why 템플릿) | "어깨 말림을 교정하는 3분 루틴" | "어깨가 앞으로 말리는 습관을 줄이는 3분 루틴" |
| `components/homework/QuickAssignDrawer.tsx:627` | 동작 배지 "재활" | "기초" 또는 "검증 큐" (강사 화면이라 위험은 낮으나 화면 캡처가 광고로 쓰일 수 있음) |
| `supabase/migrations/20260415000000_exercise_homework_init.sql` 시드 `exercise_library` | "친 턱 (Chin Tuck / 거북목 교정)" 등 | 이미 적용된 시드는 수정 마이그레이션으로 이름 변경, 회원 노출 여부 먼저 확인 |
| `lib/exercises/rehab-db.ts`, `master-db.ts` | 내부 분류명 "재활 34종" | 내부 식별자는 유지 가능. 회원·랜딩 노출 문구만 교체 |

---

## 8. 구현 로드맵

공수는 1인 풀스택 기준 인일(man-day) 추정이며, 법률 검토·PG 심사·실기기 테스트 대기 시간은 포함하지 않는다.

### Phase 0 — 선행 정리 (3~5일)

| 작업 | 공수 | 완료 기준 |
| --- | --- | --- |
| 기준 문서 개정안: 결제·알림 제외 항목, 랭킹 토큰 예외, 민감정보 동의 | 1 | 결정권자 승인 기록 |
| 카피 정리(§7.4) + `lib/copy-guard.ts` + 테스트 | 1 | `npm run verify` |
| 동의 문구 초안(건강정보·랭킹·알림) + 변호사 검토 요청 | 1 | 문구 버전 `v1` 확정 |
| 운영 미적용 마이그레이션 상태 확인(`20261120120000_homework_items_twenty.sql` 등) | 0.5 | 실제 적용 여부 기록(운영 DB 변경은 사용자 명시 요청 시에만) |
| 회원 화면 디자인 토큰 정의 | 0.5 | `globals.css` |

### Phase 1 — MVP: 평가→배정→매일 체크인 (약 4주, 18~22일)

| 우선순위 | 작업 | 공수 |
| --- | --- | --- |
| P0 | 마이그레이션 4종(§3.3 1단계) + PGlite DB 테스트(소유권·원자성·멱등·토큰·롤백) | 5 |
| P0 | `open_program_pass` lazy 주차 생성 + `submit_program_checkin` + 스트릭 재계산 | (위에 포함) |
| P0 | `/h/[token]` 패스 분기 + Why 카드 + 오늘 운동(기존 카드·음성 코치 재사용) + 체크인 UI | 4 |
| P0 | 방문 평가 폼 + 동의 게이트 + 위험 신호 체크 + 원클릭 배정 + 카톡 공유 | 4 |
| P1 | 프로그램 빌더(`/app/programs*`) + 예시 3종 + 동작 검색 훅 분리 | 4 |
| P1 | 회원 상세 프로그램 패널 + 상담 큐 이유 3종 + 브리핑 한 줄 | 2 |
| P1 | `.ics` 반복 알림 Route Handler | 1 |
| P1 | 발급권 원장(수동 지급 스크립트) + `offline_sales` + `/app/billing` 읽기 화면 | 2 |
| 게이트 | E2E(Playwright): 평가→배정→패스 열기→체크인→강사 확인, 만료/회수 패스, 두 강사 격리 | 2 |

완료 판정은 AGENTS.md 상태 구분을 따른다: 이 단계 끝은 **구현됨·로컬 검증됨**까지다. 운영 DB 적용·실기기(카카오톡 인앱 브라우저, iOS 캘린더 등록) 검증은 별도 승인 후 따로 기록한다.

### Phase 2 — 유지·확산 (약 4~5주, 20~25일)

| 우선순위 | 작업 | 공수 |
| --- | --- | --- |
| P0 | 랭킹(동의·별명·10명 미만 숨김) + 테스트 | 3 |
| P0 | Web Push: manifest·서비스 워커·구독 RPC·`pg_cron`+`pg_net`+Edge Function·VAPID | 6 |
| P1 | 온라인 강의 미디어(주차 영상 링크) + 상품 B(평가 없는 등록, 초기 설문) | 4 |
| P1 | 구독·발급권 PG 정기결제 + 웹훅 Route Handler + 멱등 | 6 |
| P2 | 알림톡 파일럿(대행사 1곳, 템플릿 심사, 발급권 연동 과금) | 4 |
| 게이트 | 실기기 매트릭스: Android Chrome/iOS PWA/카톡 인앱 각 알림·체크인 | 2 |

### Phase 3 — 수익 모델 확장 (6~8주 이상, 조건부)

| 작업 | 공수 | 착수 조건 |
| --- | --- | --- |
| 인앱 결제(PG 정산대행) + 결제 링크 + 환불/정산 대사 | 25~30 | Phase 2 이후 월 발급권 사용량·유료 원장 수가 목표치 도달, 법률·PG 심사 완료 |
| AI Why 초안(Edge Function, 레이트리밋, 금지어 필터) | 4 | 원장 인터뷰에서 Why 작성 시간이 병목으로 확인될 때 |
| 프로그램 템플릿 공유/판매(원장 간) | 미정 | 범위 밖 후보. 다강사·조직 모델 결정 이후 |

### 의존 관계

```
Phase0(기준·카피·동의) ─▶ 마이그레이션 ─▶ 패스 RPC ─┬─▶ 회원 패스 화면 ─▶ .ics
                                                   ├─▶ 평가·배정 ─▶ 회원 상세 패널
                                                   └─▶ 발급권 원장 ─▶ (P2) PG 정기결제 ─▶ (P3) 인앱 결제
                                    체크인·스트릭 ─▶ (P2) 랭킹, (P2) Web Push
```

---

## 9. 검증 계획 (AGENTS.md "데이터 접근/SQL/인증/토큰" 기준)

신규 DB 테스트 파일(기존 `tests/lessons-scheduler-db.test.mjs`의 PGlite + `asRole` 하네스 재사용):

| 파일 | 반드시 포함할 실패 케이스 |
| --- | --- |
| `tests/care-programs-db.test.mjs` | 다른 강사 프로그램 조회·수정 거부, 주차/동작의 교차 강사 FK 거부, 템플릿 수정이 진행 중 등록 스냅샷을 바꾸지 않음 |
| `tests/member-assessments-db.test.mjs` | 동의 없는 평가 거부, 다른 강사 회원 평가 거부, 정정은 새 행·원본 불변, 공개 RPC가 `private_note`를 반환하지 않음 |
| `tests/program-enrollments-db.test.mjs` | 발급권 0장이면 등록·숙제·차감 모두 없음(원자성), 같은 request 재전송 시 차감 1회(멱등), 동시 2건 등록이 잔액 1장을 같이 못 씀, 회원당 활성 등록 1개 |
| `tests/program-pass-db.test.mjs` | 없는/만료/회수 패스 동일 거부, 재발급 후 이전 패스 즉시 무효, 동시 열기 2회에도 주차 숙제 1건, 패스로 다른 등록·일반 숙제 접근 불가, 원문 토큰이 어떤 테이블에도 없음 |
| `tests/program-checkins-db.test.mjs` | 하루 1회, 같은 request 재전송 동일 응답, 다른 payload 409, 다른 주차 동작 ID 거부, 불편함 ≥6 완료 보너스 없음, 쉬는 날이 스트릭을 끊지 않음, 캐시 재계산 결과 일치 |
| `tests/program-leaderboard-db.test.mjs`(P2) | 미동의 회원 미노출, 다른 센터 미노출, 10명 미만 숨김, 실명 미반환 |
| `tests/copy-guard.test.mjs` | 금지어 탐지·대체 제안 |

각 마이그레이션 하단 ROLLBACK 블록을 테스트에서 실제 실행해 "적용 → 롤백 → 재적용"이 성공하는지 확인한다. 그 뒤 `npm run verify`, `npm run build`.

배포 후보 게이트(별도 승인): 실제 두 강사 계정 격리, 유효/만료/회수 패스, 카카오톡 인앱 브라우저에서 패스 열기·체크인·`.ics` 등록, iOS·Android 실기기, 데이터 복구 절차.

---

## 10. 결정이 필요한 항목

| # | 결정 | 권장안 | 영향 |
| --- | --- | --- | --- |
| D1 | 기준 문서에서 결제·구독·알림 제외 해제 | 1단계 발급권·.ics만 먼저 해제, 알림톡·인앱 결제는 계속 제외 | Phase 1 착수 여부 |
| D2 | 랭킹을 위한 토큰 불변조건 예외 | 동의 + 별명 + 점수만, 10명 미만 숨김 | Phase 2 랭킹 |
| D3 | 오프라인 세션의 행위 범위 정의(수기 시술 포함 여부) | 운동 지도 + 보조 스트레칭으로 한정, 변호사 검토 | 랜딩·온보딩 문구, 법적 리스크 |
| D4 | 건강정보 동의 방식 | 방문 시 태블릿 체크 + 패스 첫 화면 재확인 | 평가 저장 게이트 |
| D5 | 발급권 차감 시점 | 등록 생성 시(체험 등록 포함) | 과금 공정성·지표 |
| D6 | 스트릭 늦은 기록 유예(새벽 3시) | 1단계는 유예 없음 | 4060 사용성 |
| D7 | 가격(구독·발급권·상품 표시가) | 무료 10센터 기간에는 청구 없이 발급권 사용량만 측정 | 수익화 시점 |
| D8 | 회원당 동시 진행 프로그램 수 | 1개 | 데이터 모델 UNIQUE |

---

## 부록 A. 신규·변경 파일 목록 (Phase 1)

```
supabase/migrations/20261201000000_care_programs.sql                    (신규)
supabase/migrations/20261201010000_member_assessments_consents.sql      (신규)
supabase/migrations/20261201020000_program_enrollments.sql              (신규, homework 컬럼 2개 추가)
supabase/migrations/20261201030000_program_checkins_points.sql          (신규)
supabase/migrations/20261201040000_trainer_credits.sql                  (신규)
lib/program-schemas.ts            Zod: 템플릿·평가·등록·체크인·패스 DTO
lib/program-server.ts             server-only 읽기
lib/program-pass-token.ts         32바이트 base64url 생성·형식 검사·SHA-256
lib/program-streak.ts             스트릭/점수 표시 계산(순수 함수, 테스트 대상)
lib/program-presets.ts            시작용 템플릿 3종
lib/copy-guard.ts                 금지어 검사
lib/consent-copy.ts               동의 문구·버전
app/actions/programs.ts | enrollments.ts | assessments.ts | checkins.ts
app/app/programs/{page,new/page,[id]/page}.tsx
app/app/members/[id]/assessment/new/page.tsx
app/app/billing/page.tsx
app/h/[token]/page.tsx            (변경: 패스 형식 분기)
app/h/[token]/ProgramPassView.tsx, WhyCard.tsx, StreakHeader.tsx, CheckinPanel.tsx
app/h/[token]/calendar.ics/route.ts
components/programs/ProgramBuilder.tsx, AssessmentForm.tsx, EnrollmentPanel.tsx
components/homework/useExerciseSearch.ts   (QuickAssignDrawer에서 분리)
components/TrainerNav.tsx         (변경: 프로그램 탭)
lib/care-queue.ts, lib/briefing/rules.ts   (변경: 이유·브리핑 추가)
stores/program-builder-store.ts
tests/*-db.test.mjs 6종 + copy-guard.test.mjs + e2e/program-pass.spec.ts
```

## 부록 B. 기존 기능에 주는 영향 확인표

| 기존 요소 | 변경 | 회귀 위험 |
| --- | --- | --- |
| `homework` 테이블 | nullable 컬럼 2개 + 부분 UNIQUE 인덱스 | 낮음. 기존 행은 NULL, 기존 RPC는 새 컬럼을 모름 |
| `open_homework` / `submit_homework_feedback_v2` | 변경 없음 | 없음 |
| `homework_logs` | 체크인 시 1행 추가 기록 | 대시보드 로그 수 증가(컬럼 축소 조회라 Egress 영향 작음) |
| 마일스톤 리포트 | 주차 숙제가 숙제 목록에 포함됨 | 리포트가 "숙제 N건"을 세는 방식 확인 필요(주차 숙제는 주 1건이라 과대 계상 없음) |
| `QuickAssignDrawer` | 검색 훅 분리(동작 동일) | 중간. 분리 후 기존 테스트·E2E 재실행 |
| `middleware.ts`, `next.config.ts`, `vercel.json` | 변경 없음(`/h/*` 헤더 추가만 권장) | 없음 |
| 자체 PostgreSQL 이전(ADR-001) | 신규 테이블은 `(id, trainer_id)` 복합 FK·해시 토큰·멱등 원장으로 ADR 목표 모델과 같은 형태 | 이전 시 테이블 추가 매핑 필요(`app.*` 스키마) |
