# 데이터 v2 · 운동 루프 · 재등록 지표 그래프 실행 계획

> 문서 상태: **실행 계획 (미구현)**
> 작성일: 2026-12-09
> 실행 대상: 야간 작업 에이전트
> 우선 기준: `AGENTS.md` > `docs/DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md` > 이 문서. 충돌하면 앞 문서를 따른다.
> 근거: 빅데이터설계(이우기 교수님) 기말 발표에서 확정한 5W1H 데이터 설계(13개 논리 테이블).

---

## 0. 이 문서로 할 일 (요약)

1. **데이터 v2 확장:** 13개 논리 테이블을 지금 Supabase 스키마 위에 **추가 방식(expand)**으로 올린다. 기존 테이블 이름은 바꾸지 않는다.
2. **운동 루프:** `수업 준비 → 수업 완료 기록 + 숙제(플랜) → 회원 집 운동 + 설문 → 원장 피드백 → 다음 수업 준비`가 새 테이블 위에서 끊김 없이 돈다.
3. **재등록 지표 그래프:** 강사 화면 `app/app/members/[id]/page.tsx`의 **요약 탭**에 통증 추이·이행률·측정 개선을 그래프로 바로 보여 준다.

### 작업 경계 (반드시 지킴)

- 새 브랜치에서 작업한다. `main`에 직접 커밋하지 않는다.
- **운영 Supabase에 마이그레이션을 적용하지 않는다.** SQL은 파일로 추가하고 PGlite·로컬에서만 검증한다. 운영 적용은 사용자 승인 사항이다.
- 기존 RPC 계약(`open_homework`, `open_homework_checked`, `submit_homework_feedback(_v2)`, `create_homework(_v2)`, `report_homework_event`, `complete_lesson` 등)은 **시그니처·응답을 바꾸지 않는다.** 새 함수를 추가하고, 기존 함수에는 새 테이블로의 이중 기록만 덧붙인다.
- 상태 라벨은 `구현됨` / `로컬 검증됨` / `실환경 검증됨` / `운영 적용됨`을 구분해 `docs/LATEST_HANDOFF.md`에 기록한다.
- 새 차트 라이브러리를 추가하지 않는다. 그래프는 SVG 컴포넌트로 직접 그린다 (무료 티어 번들 비용 기준).

---

## 1. 논리 설계 (13개) ↔ 물리 테이블 매핑

그림: `docs/assets/data-v2/erd_core13.png` (최종 13개), `erd_core8.png`, `erd_core10.png`, `erd_vs_prescription.png`

| 논리 이름 (발표·보고서) | 5W1H | 물리 테이블 | 조치 |
|---|---|---|---|
| 센터 | Where | `centers` | **신규** |
| 트레이너 | Who | `profiles` | `center_id` 추가 |
| 회원 | Why | `members` | `center_id` 추가 (소유권은 기존 `trainer_id` 유지) |
| 수업 예약 | 일정·사전 체크 | `lessons` | 사전 체크 칸 추가 |
| **운동 플랜** | How ① | `homework` | 종료일·플랜 상태 추가. 이름 유지 |
| 플랜 상세 | How_detail (숙제 배정) | `homework_items` | `exercise_id` FK, 주기, 시작일·중단일 추가 |
| 동작 | What | `exercise_catalog` | `center_id`(비면 기본 동작), 측정 단위·개선 방향·평가 여부 추가 |
| **운동** | How ② | `workouts` | **신규** — 하루 한 줄 |
| 운동 상세 | How_detail (실제 기록) | `workout_items` | **신규** — 동작별 실제 기록·통증 |
| 위험 알림 | 후속 업무 | `risk_alerts` | **신규** |
| 신체 부위 | 코드·트리 | `body_parts` | **신규** + 시드 |
| 회원 몸 상태 | 회원의 위크 (민감정보) | `member_conditions` | **신규** |
| 동작_부위 | M:N (추천 매칭) | `exercise_body_parts` | **신규** |

핵심 관계:

- 운동 플랜(`homework`) → 운동(`workouts`): 운동의 Why. `workouts.homework_id` NOT NULL.
- 운동 → 운동 상세(`workout_items`): 식별 관계.
- 동작(`exercise_catalog`) → 플랜 상세(계획), 동작 → 운동 상세(실제): 의미가 다르므로 둘 다 둔다.
- 집 숙제의 운동 상세 동작은 같은 플랜의 플랜 상세에 있는 동작만 허용한다 (RPC에서 검사). 수업 중 기록은 플랜 상세에 없어도 된다.
- 운동 상세 → 위험 알림.
- 신체 부위 코드가 회원 몸 상태·운동 상세(통증 부위)·동작_부위를 같은 언어로 묶는다.

물리 구현 원칙: 논리 ERD의 복합 PK는 **uuid 서로게이트 PK + UNIQUE 제약**으로 구현한다. 소유권 검사가 필요한 신규 테이블은 저장소 기존 패턴(`lessons`의 `(member_id, trainer_id)` 복합 FK)처럼 `trainer_id`를 두고 부모와 복합 FK로 묶는다. 이 중복은 RLS·소유권 검사용이며 보고서에 그렇게 기록한다.

---

## 2. 1단계 — 스키마 확장 마이그레이션

파일: `supabase/migrations/20261209000000_data_v2_expand.sql` (추가만, 삭제 없음)

### 2-1. 신규 테이블

```text
centers
  id uuid PK default gen_random_uuid()
  name text not null, address text
  created_at timestamptz not null default now()

body_parts                       -- 코드·트리
  id text PK                     -- 'knee_l' 대신 'knee' 같은 부위 코드 (좌우는 기록 쪽 side 칸)
  parent_id text null references body_parts(id)   -- 최상위는 NULL
  name text not null, model_region text null, sort_order smallint
  시드(최소): upper, lower, trunk / neck, shoulder, elbow, wrist, upper_back,
             lower_back, hip, knee, ankle, foot  (한글 name 포함)

exercise_body_parts              -- 동작_부위 (M:N)
  exercise_id uuid references exercise_catalog(id) on delete cascade
  body_part_id text references body_parts(id)
  role text not null check (role in ('strengthen','release','mobility'))
  PK (exercise_id, body_part_id)

member_conditions                -- 회원 몸 상태 (회원의 위크, 민감정보)
  id uuid PK, trainer_id uuid not null, member_id uuid not null
  FK (member_id, trainer_id) → members(id, trainer_id) on delete cascade
  seq integer not null, UNIQUE (member_id, seq)
  body_part_id text not null references body_parts(id)
  side text null check (side in ('L','R','B'))
  condition_kind text not null check (condition_kind in ('pain','post_op','rom_limit','weakness'))
  severity text not null check (severity in ('mild','moderate','severe'))
  started_on date, resolved_on date null, check (resolved_on is null or resolved_on >= started_on)
  created_at, updated_at

workouts                         -- 운동 (How ②, 하루 한 줄)
  id uuid PK, trainer_id uuid not null
  homework_id uuid not null, FK (homework_id, trainer_id) → homework(id, trainer_id)
      (homework에 (id, trainer_id) UNIQUE가 없으면 이 마이그레이션에서 추가)
  performed_on date not null     -- Asia/Seoul 기준 날짜
  kind text not null check (kind in ('class','home'))   -- 구분: 수업·숙제
  UNIQUE (homework_id, performed_on, kind)
  coach_trainer_id uuid null references auth.users(id)
  check (kind = 'home' or coach_trainer_id is not null)  -- 수업이면 지도 트레이너 필수
  lesson_id uuid null references lessons(id)            -- 수업일 때 연결 (선택)
  feel text null check (feel in ('good','uneasy','hurt'))  -- 회원 체감 3택
  member_note text null
  trainer_comment text null      -- 원장 한마디 (확인)
  reviewed_by uuid null, reviewed_at timestamptz null
  check ((reviewed_by is null) = (reviewed_at is null))
  request_id uuid not null, UNIQUE (homework_id, request_id)   -- 멱등성
  created_at timestamptz not null default now()

workout_items                    -- 운동 상세 (실제 기록)
  id uuid PK, workout_id uuid not null references workouts(id) on delete cascade
  exercise_id uuid not null references exercise_catalog(id)
  UNIQUE (workout_id, exercise_id)
  completed boolean not null default true
  done_sets smallint null, done_reps smallint null, done_seconds integer null, intensity text null
  measured_value numeric null    -- 평가 동작일 때 (단위는 exercise_catalog.measure_unit)
  pain_body_part_id text null references body_parts(id)
  pain_side text null check (pain_side in ('L','R','B'))
  pain_score smallint null check (pain_score between 0 and 10)
  numbness boolean not null default false
  -- 새 RPC는 pain_score가 있으면 pain_body_part_id를 요구한다. 레거시 백필 행만 부위 NULL 허용 (제약 대신 RPC에서 검사)

risk_alerts                      -- 위험 알림 (후속 업무)
  id uuid PK, trainer_id uuid not null
  workout_item_id uuid not null references workout_items(id) on delete cascade
  reason text not null check (reason in ('pain_high','pain_jump','numbness'))
  UNIQUE (workout_item_id, reason)
  raised_at timestamptz not null default now()
  ack_trainer_id uuid null, acked_at timestamptz null, ack_note text null
  check ((ack_trainer_id is null) = (acked_at is null))
```

### 2-2. 기존 테이블 칸 추가

```text
profiles          + center_id uuid null references centers(id)
members           + center_id uuid null references centers(id)
lessons           + precheck_condition text null check (in ('good','ok','bad'))
                  + precheck_pain smallint null check (0..10)
                  + prechecked_at timestamptz null
homework          + ends_on date null
                  + plan_state text not null default 'active' check (in ('active','ended'))
                    (기존 status는 링크 전달 상태라 의미가 다르다. 건드리지 않는다)
homework_items    + exercise_id uuid null references exercise_catalog(id)
                    (exercise_snapshot의 id로 백필. 스냅샷 칸은 유지 — 처방 당시 이름 보존)
                  + frequency_kind text null check (in ('daily','every_other','weekly_n'))
                  + per_week smallint null check (1..7)
                  + starts_on date null, stopped_on date null
                  + UNIQUE (homework_id, exercise_id) where exercise_id is not null
                    (기존 데이터에 중복이 있으면 UNIQUE 대신 리포트만 남기고 중단 사유 기록)
exercise_catalog  + center_id uuid null references centers(id)   -- NULL = 기본 동작
                  + measure_unit text null check (in ('deg','cm','sec','rep','kg'))
                  + better_direction text null check (in ('up','down'))
                  + is_assessment boolean not null default false
```

### 2-3. RLS

- 모든 신규 테이블에 RLS를 켠다. 강사는 `trainer_id = auth.uid()`인 행만 select/insert/update.
- `workout_items`·`risk_alerts`의 select는 부모 `workouts.trainer_id = auth.uid()`로 판정 (또는 `risk_alerts.trainer_id`).
- `body_parts`: 인증 사용자 read-only. `exercise_body_parts`: 기본 동작은 read-only, `center_id`가 내 센터인 동작만 쓰기.
- `exercise_catalog`의 센터 동작: `center_id`가 내 `profiles.center_id`와 같을 때만 insert/update.
- 회원(토큰) 쪽은 테이블에 직접 접근하지 않는다. 전부 SECURITY DEFINER RPC로만.
- `member_conditions`는 민감정보다. 토큰 RPC 응답에 절대 포함하지 않는다.

### 2-4. 롤백

같은 파일 주석 또는 `supabase/migrations/rollback/20261209000000_data_v2_expand.down.sql`에 역순 drop을 둔다 (신규 테이블·칸만).

---

## 3. 2단계 — RPC (원자성·멱등성)

파일: `supabase/migrations/20261209010000_data_v2_rpc.sql`

모든 쓰기 RPC는 한 트랜잭션, `request_id` 멱등, 소유권 재확인. 실패 코드는 기존 함수 스타일(짧은 영문 코드 문자열)을 따른다.

| 함수 | 호출자 | 하는 일 |
|---|---|---|
| `save_lesson_precheck(p_token, p_condition, p_pain, p_request_id)` | 회원(토큰) | 토큰의 회원에게 가장 가까운 미래 `scheduled` 수업에 사전 체크 저장. 수업이 없으면 `no_upcoming_lesson`. |
| `complete_lesson_with_plan(p_lesson_id, p_class_items jsonb, p_plan jsonb, p_request_id)` | 강사 | ① `lessons` 완료 처리 ② `workouts(kind='class', coach=auth.uid(), lesson_id)` + `workout_items` 기록 ③ 숙제 동작이 있으면 `homework`(플랜) + `homework_items`(exercise_id·주기·starts_on) 생성 — 내부적으로 `create_homework_v2` 규칙 재사용 ④ 새 플랜 생성 시 같은 회원의 이전 active 플랜을 `ended`로 바꾸고 `ends_on` 기록. 한 트랜잭션. 응답: 플랜 id·토큰·카톡 문장(기존 형식). |
| `submit_workout(p_token, p_performed_on, p_items jsonb, p_feel, p_note, p_request_id)` | 회원(토큰) | `(homework, performed_on, 'home')` 한 줄 upsert + `workout_items`. 동작은 같은 플랜의 `homework_items`(중단되지 않은 것)만 허용 → 아니면 `exercise_not_in_plan`. 위험 알림 자동 생성(아래 규칙). 같은 request_id 재시도는 같은 결과 반환. |
| `review_workouts(p_workout_ids uuid[], p_comment text, p_request_id)` | 강사 | 여러 운동 줄을 한 번에 확인(1탭 일괄 확인). comment는 선택. |
| `ack_risk_alert(p_alert_id, p_note)` | 강사 | 위험 알림 확인 기록. |
| `upsert_member_condition(...)` / `resolve_member_condition(p_id, p_resolved_on)` | 강사 | 회원 몸 상태 갱신. 해결은 삭제하지 않고 `resolved_on`만 찍는다. |
| `stop_plan_item(p_homework_item_id, p_stopped_on)` | 강사 | 숙제 중간 변경. 과거 이행률 분모 보존. |
| `get_member_renewal_metrics(p_member_id, p_from date, p_to date)` | 강사 | 그래프용 JSON (5장 정의). SECURITY INVOKER + RLS 또는 소유권 재확인. |

### 위험 알림 규칙 (`submit_workout` 안에서)

- `pain_high`: `pain_score >= 7`
- `pain_jump`: 같은 회원·같은 `pain_body_part_id`의 **직전** `workout_items.pain_score`(수행일·생성시각 순, 수업·숙제 모두) 대비 `+3` 이상. 부위가 없으면 같은 `exercise_id` 직전 값과 비교.
- `numbness`: `numbness = true`
- 같은 항목·같은 사유는 한 번만 (UNIQUE). 회원 화면은 `pain_high`·`numbness`일 때 "즉시 중단하고 의료기관 진료를 권고합니다" 안내를 띄운다.

### 기존 함수 이중 기록

- `submit_homework_feedback_v2`(지금 회원 화면이 쓰는 경로)가 성공하면, 같은 트랜잭션에서 `workouts(kind='home', performed_on=제출일 Asia/Seoul)` + `workout_items`(동작별 완료 여부, `discomfort_level`은 부위 없는 pain_score로)를 함께 기록한다. 응답은 바꾸지 않는다.
- `report_homework_event`의 `pain` 이벤트는 지금처럼 `homework_logs`에 남기고, 해당 날짜 운동 줄이 있으면 통증만 반영한다(없으면 만들지 않음).

---

## 4. 운동 루프 — 화면과 데이터 흐름

| 단계 | 화면 (기존 경로) | 쓰는 함수 | 남는 데이터 |
|---|---|---|---|
| ① 사전 체크 (수업 1~2시간 전) | `/h/[token]` 상단에 "오늘 수업 전 체크" 카드 (다음 수업이 24시간 안일 때만) | `save_lesson_precheck` | `lessons.precheck_*` |
| ② 수업 준비 | `/app/session/[memberId]`, 회원 상세 요약 브리핑 | 조회 | 사전 체크 + 지난 수업 이후 운동 줄 + 통증 변화 + 미확인 위험 알림 |
| ③ 수업 완료 + 숙제 | 스케줄의 수업 완료 시트 (`/app/schedules`) — "오늘 한 동작" 체크리스트(지난 수업 복사 기본값) + "숙제로 보낼 동작 1~3개" + 주기 | `complete_lesson_with_plan` | `workouts(class)` + `workout_items` + 새 `homework`·`homework_items` |
| ④ 회원 집 운동 + 설문 | `/h/[token]` 운동 → 완료 화면 설문: 동작별 완료 + 체감 3택(괜찮았어요·약간 불편·많이 아픔). **불편·아픔을 고른 경우에만** 부위·점수(0~10)·저림을 묻는다 | `submit_workout` (또는 기존 경로 + 이중 기록) | `workouts(home)` + `workout_items` + `risk_alerts` |
| ⑤ 원장 피드백 | `/app` 홈의 "확인할 기록" — 예외 우선: ⓐ 위험 알림·통증 상승·2일 미수행 회원 먼저, ⓑ 정상 완료는 1탭 일괄 확인 + 한마디 프리셋 | `review_workouts`, `ack_risk_alert` | `workouts.reviewed_*`, `trainer_comment`, `risk_alerts.acked_*` |
| → 다음 ① | 회원은 `/h/[token]`에서 원장 한마디를 본다 | — | — |
| 4주마다 | 수업 완료 시트에서 평가 동작(`is_assessment`)의 측정값 입력 + 회원 몸 상태 갱신 | `complete_lesson_with_plan`, `upsert_member_condition` | `workout_items.measured_value`, `member_conditions` |

용어: 화면·카톡 문구에서는 "처방"을 쓰지 않는다. "숙제", "오늘의 운동", "운동 플랜"을 쓴다.

---

## 5. 회원 상세 요약 탭 — 재등록 지표 그래프

> 상태(2026-12-09): **구현됨 · 로컬 검증됨** — `RenewalMetricsPanel`·SVG 차트 3종·데모 `/demo/members/[id]`. 운영 DB 미적용(지표 함수 미적용 시 오류 상태로 보임). 아래 내용은 구현 기준으로 남긴다.

위치: `app/app/members/[id]/page.tsx`의 `activeTab === "summary"` 블록. **수업 전 브리핑 카드 아래**에 `RenewalMetricsPanel`을 넣는다. 기존 `MemberProgressPanel`은 유지(레거시 측정)하되, 새 패널에 측정 개선이 나오면 접어서 아래로 내린다.

### 5-1. 컴포넌트

- `components/member-progress/RenewalMetricsPanel.tsx` — 패널(데이터 로딩·빈 상태·오류)
- `components/member-progress/charts/LineChart.tsx` — SVG 선 그래프 (점·툴팁 대신 마지막 값 라벨, 수업일 세로 점선 표시)
- `components/member-progress/charts/WeeklyBars.tsx` — 주간 막대
- `components/member-progress/charts/KpiTile.tsx`
- 데이터: `lib/renewal-metrics.ts`(Zod 스키마 + 계산 보조), TanStack Query 훅 `useRenewalMetrics(memberId)`가 `get_member_renewal_metrics` 호출. 서버 상태를 Zustand에 복사하지 않는다.
- 데모 모드: `lib/demo-seed.ts`에 4주치 합성 데이터(통증 7→3, 이행률 60→85%, ROM 90→120°)를 추가해 로그인 없이 확인 가능하게.
- 모바일 390px 기준, 디자인 토큰(`ds-section-title`, `text-ink-*`, `bg-subtle`)을 그대로 쓴다. 색으로만 뜻을 전하지 않는다(라벨 병기).

### 5-2. 그래프 4개 (위에서 아래 순서)

1. **KPI 타일 4개 (한 줄 2×2)**
   - 통증 변화: 대표 부위의 첫 통증 → 최근 통증 (예: `7 → 3`, `−57%`)
   - 4주 이행률: `%`
   - 출석률: `%`
   - 원장 확인: 최근 4주 확인한 운동 줄 수
2. **통증 추이 (선)**: x = 수행일, y = 0~10. 부위별 선(최근 통증 기록이 많은 부위 최대 2개). 수업일은 세로 점선. 부위가 없는 레거시 통증은 "부위 미기록" 한 선으로.
3. **주간 이행률 (막대)**: 최근 8주, 주별 `수행한 숙제 날 ÷ 예정 날`.
4. **측정 개선 (선 또는 전후 비교)**: 평가 동작별 측정값, 목표값이 있으면 가로 점선. 단위·개선 방향(`better_direction`)으로 좋아짐/나빠짐 문구.

빈 상태: "숙제 기록이 2번 이상 쌓이면 변화 그래프가 그려져요" (데이터 1건 이하일 때).

### 5-3. 지표 정의 (`get_member_renewal_metrics`)

```text
대표 부위         = 기간 내 pain_score 기록이 가장 많은 pain_body_part_id (없으면 NULL 묶음)
통증 시계열       = workout_items ⨝ workouts ⨝ homework(member_id)
                   where pain_score is not null, 수행일·생성시각 순
                   → [{date, body_part_id, score, kind}]
통증 변화         = 대표 부위의 첫 점수, 최근 점수, (최근 − 첫) / 첫   (첫 = 0이면 비율 NULL)
예정 날 수        = 각 homework_items에 대해 [max(starts_on, 기간 시작), min(stopped_on, homework.ends_on, 오늘, 기간 끝)]
                   구간에서 frequency_kind로 센 날 수
                   (daily = 일수, every_other = ceil(일수/2), weekly_n = per_week × 주 수)
                   한 플랜의 숙제 날은 동작별이 아니라 날짜 기준: 플랜의 하루 = 1회
수행한 날 수      = workouts(kind='home') 중 completed 항목이 1개 이상인 날
이행률            = 수행한 날 ÷ 예정 날 (주별·4주 합)
출석률            = lessons status 'completed' ÷ (completed + no_show), 기간 내
측정 시계열       = workout_items.measured_value where exercise.is_assessment, 동작별
원장 확인         = workouts.reviewed_at is not null 개수
```

응답 형태(예시):

```json
{
  "pain": { "primaryBodyPartId": "lower_back", "first": 7, "latest": 3, "changeRate": -0.57,
            "series": [{ "date": "2026-11-02", "bodyPartId": "lower_back", "score": 7, "kind": "class" }] },
  "adherence": { "last4Weeks": 0.85, "weekly": [{ "weekStart": "2026-11-02", "done": 3, "planned": 4 }] },
  "attendance": { "rate": 1.0, "completed": 4, "noShow": 0 },
  "measures": [{ "exerciseId": "…", "name": "무릎 굽힘 ROM", "unit": "deg", "betterDirection": "up",
                 "target": 130, "series": [{ "date": "2026-11-02", "value": 90 }] }],
  "reviewedCount": 9
}
```

---

## 6. 3단계 — 기존 데이터 옮기기 (백필)

파일: `supabase/migrations/20261209020000_data_v2_backfill.sql` (멱등: 이미 옮긴 행은 건너뜀)

- `homework_submissions` → `workouts(kind='home', performed_on = submitted_at의 Asia/Seoul 날짜, request_id = submission id)`
- `homework_item_results` → `workout_items(completed)` — `exercise_id`는 `homework_items.exercise_id`(백필된 값). 없으면 건너뛰고 건수 리포트.
- 스냅샷의 `discomfort_level`, `homework_logs(kind='pain')`의 `pain_level` → 해당 날짜 운동 줄의 `pain_score` (부위 NULL)
- `homework_items.exercise_snapshot->>'id'` → `homework_items.exercise_id`
- `member_progress_*`는 옮기지 않는다 (목표 확장 시 별도 계획). 요약 탭에서는 기존 패널로 계속 보인다.
- 백필 후 검증 쿼리: 원본 제출 수 = 새 home 운동 수, 원본 동작 결과 수 = 새 운동 상세 수(건너뛴 수 제외).

4단계(읽기 전환)·5단계(옛 테이블 정리)는 이번 작업 범위가 아니다.

---

## 7. 테스트와 완료 기준

PGlite DB 테스트 (`tests/data-v2-*.test.mjs`), 기존 테스트 스타일을 따른다.

- 소유권: 강사 B가 강사 A 회원의 `workouts`·`workout_items`·`risk_alerts`·`member_conditions`를 읽기/쓰기 못함. 토큰 RPC로 다른 회원 데이터 접근 불가.
- 원자성: `complete_lesson_with_plan` 중간 실패(잘못된 exercise_id) 시 수업 완료·운동·플랜이 하나도 남지 않음.
- 멱등성: 같은 `request_id`로 `submit_workout`·`complete_lesson_with_plan` 두 번 호출 → 한 번만 기록, 같은 응답.
- 제약: 숙제에 플랜 밖 동작 제출 → `exercise_not_in_plan`. `(homework, date, kind)` 중복 없음. 수업 줄에 지도 트레이너 없으면 실패.
- 위험 알림: 7점, 직전 대비 +3, 저림 각각 생성 / 중복 생성 안 됨 / 확인 기록.
- 지표: 합성 4주 데이터로 `get_member_renewal_metrics`의 통증 변화·이행률(일시 중단 포함)·출석률이 손계산 값과 일치.
- 롤백: down 스크립트 적용 후 기존 테스트 전부 통과.
- UI: `npm run verify` 통과. `/app/members/[id]` 요약 탭을 데모 데이터로 390px 확인(그래프 4개, 빈 상태, 오류 상태).

완료 시 `docs/LATEST_HANDOFF.md` 맨 위에 `## 2026-12-09: 데이터 v2 · 운동 루프 · 재등록 그래프` 항목을 추가하고, 무엇이 `구현됨`/`로컬 검증됨`인지, **운영 DB 미적용**임을 적는다.

---

## 8. 오늘 밤 작업 순서 (우선순위)

1. 브랜치 생성, `git status` 확인, 로컬 복구 스냅샷 (AGENTS.md)
2. 1단계 확장 SQL + RLS + 롤백 + 소유권·제약 테스트
3. `submit_workout` + 위험 알림 + 기존 제출 함수 이중 기록 + 테스트
4. `get_member_renewal_metrics` + 지표 테스트
5. 요약 탭 그래프 (데모 데이터로 먼저) + `npm run verify`
6. `complete_lesson_with_plan`, `review_workouts`, `save_lesson_precheck` + 화면 연결
7. 백필 SQL + 검증 쿼리
8. 핸드오프 기록

중단 조건: 기존 테스트가 깨지고 원인이 기존 계약 변경에 있으면 그 단계에서 멈추고 핸드오프에 사유를 남긴다. 운영 DB 접근이 필요한 단계는 하지 않는다.
