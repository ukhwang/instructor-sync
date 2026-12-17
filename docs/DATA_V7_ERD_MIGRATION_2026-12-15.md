# 데이터 v7 — ERD v7(19개 논리 테이블) DB 구축 1단계

> 문서 상태: **실행 기록 · 2026-12-15**
> 상태: **구현됨 · 로컬 검증됨 · 운영 미적용 · 앱 미전환**
> 상위 기준: `AGENTS.md` > `DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md` > 이 문서

## 1. 결정

빅데이터설계 수업에서 5W1H로 다시 그린 **ERD v7**을 운동숙제 DB 구조로 확정했다.
그림: `docs/assets/data-v7/erd-v7.png`. 논리 모델 DBML(한글 이름, dbdiagram.io에 붙여 넣기용): `docs/assets/data-v7/erd-v7-logical.dbml`.

- How ① **운동 플랜**(`homework`) → How ② **운동**(`workouts`). 앞의 How가 다음 How의 Why다.
- 회원의 몸은 **회원 몸 상태 → 플랜_대상 상태 → 운동 플랜**으로 이어진다 (교수님 피드백 "팔다리 잘린 회원" 해소).
- 몸 상태는 '해결'되지 않는다. **관리 상태**(관리 중 · 유지 관리 · 관리 종료)를 두고, 평가는 **몸 상태 경과**에 덮어쓰지 않고 쌓는다.
- 확장: 원장이 등록한 동작을 다른 센터와 **공유**하고, 가져가면 원작자에게 **포인트**를 준다.

이번 단계는 **DB만 덧붙인다.** 지금 앱이 부르는 RPC의 이름·인자·응답 모양은 바뀌지 않는다(새 거절 사유 `plan_ended` 하나 추가, 앱 문구 반영). 앱 화면을 v7 구조로 바꾸는 일은 다음 단계다.

## 2. ERD v7 → 물리 테이블

| ERD v7 (논리) | 물리 테이블 | 이번 변경 |
| --- | --- | --- |
| 센터 | `centers` | 없음 |
| 트레이너 | `profiles` | 없음 |
| 회원 | `members` | `sex`, `birth_date` 추가 |
| 신체 측정 | `member_body_measurements` | **신규** (회원 # + 순번, 하루 1줄) |
| 신체 부위 | `body_parts` | 없음 (트리 · 자기 참조) |
| 동작_부위 | `exercise_body_parts` | 공유 동작도 읽기 허용 |
| 회원 몸 상태 | `member_conditions` | `care_state`, `care_ended_on` 추가. `resolved_on` 은 트리거로 동기화 |
| 몸 상태 경과 | `member_condition_progress` | **신규** (상태 + 평가일). 기존 심한 정도 변경도 그날 경과로 남김 |
| 수업 예약 | `lessons` | 상태에 `absent`(결석) · `postponed`(연기) 추가, 연기는 시간 칸을 비움 |
| 운동 플랜 | `homework` | `(id, member_id)` UNIQUE |
| 플랜 상세 | `homework_items` | 우리 센터 + 공통 라이브러리 동작만 (트리거) |
| 플랜_대상 상태 | `plan_target_conditions` | **신규** |
| 운동 | `workouts` | `member_id` 추가 + 플랜·예약과 같은 회원 복합 FK. 하루 키 변경 |
| 운동 상세 | `workout_items` | 없음 |
| 운동 확인 | `workout_reviews` | **신규**. 지금 앱이 쓰는 `workouts.reviewed_*` 를 트리거로 옮겨 적음 |
| 위험 알림 | `risk_alerts` | +3 상승 알림은 5점 이상일 때만 |
| 동작 | `exercise_catalog` | `author_trainer_id`, `share_state`, `shared_at`, `source_exercise_id`(자기 참조) |
| 동작 가져오기 | `exercise_imports` | **신규** (공유의 How) |
| 포인트 내역 | `trainer_point_ledger` + 뷰 `trainer_points` | **신규**. 잔액은 저장하지 않고 합계로 계산 |

## 3. 마이그레이션

| 파일 | 내용 |
| --- | --- |
| `20261215000000_data_v7_expand.sql` | 칸·테이블·복합 FK·RLS·동기화 트리거 추가, 기존 행 백필. 지우거나 이름 바꾸는 것 없음 |
| `20261215010000_data_v7_rules.sql` | 키 교체와 그 키를 쓰는 RPC 수정을 **한 거래**에서, 새 RPC 추가 |
| `rollback/20261215010000_data_v7_rules.down.sql` | 원래 함수 본문 · 제약으로 되돌림. v7에서만 가능한 데이터가 있으면 멈춤 |
| `rollback/20261215000000_data_v7_expand.down.sql` | v7 테이블 · 칸 · 트리거 제거 (rules.down 다음에 실행) |
| `20261215020000_data_v7_link_and_alert_rules.sql` | 링크 유효 기간 = 플랜 기간, 정정된 기록의 알림 표시(`corrected_at`) |
| `rollback/20261215020000_data_v7_link_and_alert_rules.down.sql` | 위 트리거 · 칸 제거 (가장 먼저 실행). 늘어난 만료 시각은 그대로 남음 |

`20261215010000` 은 생성기로 만들었다. 기존 함수 본문을 원본 마이그레이션에서 그대로 가져오고, 바꿀 줄만 정확히 한 번씩 치환한다(치환 대상이 없거나 여러 번 나오면 생성이 멈춘다). 바뀐 곳 전체는 아래 표에 있다.

### 바뀐 기존 함수 (응답 모양 그대로)

| 함수 | 바뀐 점 |
| --- | --- |
| `set_lesson_status` | `absent`, `postponed` 도 받음 |
| `complete_lesson_with_plan` (상태) | 결석 · 연기 예약은 `invalid_status`, 남의 센터 동작 플랜은 `invalid_plan` |
| `submit_workout`, `data_v2_mirror_submission` | 숙제 하루 키: `(homework_id, performed_on) WHERE kind='home'`. 끝난 플랜의 종료일 이후 기록은 `plan_ended` |
| `complete_lesson_with_plan` | 수업 키: `(lesson_id) WHERE kind='class'` → 같은 날 수업 2번 가능. 이전 플랜 종료일 = max(기존 규칙, 작성일, 마지막 기록일) |
| `data_v2_raise_risk_alerts` | `pain_jump` 은 이번 통증 5점 이상일 때만 |
| `guard_exercise_catalog_version` | 공개된 동작도 공유 칸(`share_state`, `shared_at`)은 바꿀 수 있음. 내용 칸은 여전히 새 버전으로만 |

### 새 RPC (모두 `authenticated` 만 실행, anon 불가)

| RPC | 규칙 |
| --- | --- |
| `add_member_body_measurement(member, day, height, weight)` | 내 회원만, 미래 날짜 불가, 같은 날 다시 보내면 그 줄 수정(멱등) |
| `assess_member_condition(condition, severity, day, pain, rom, note)` | 관리 종료 상태 거절, 시작일 이전·미래 거절. 경과를 쌓고 가장 최근 평가를 현재 심한 정도로 |
| `set_member_condition_care(condition, state, day)` | 관리 중 ↔ 유지 관리, 관리 종료는 되돌리지 않음 |
| `set_plan_targets(plan, [{condition_id, goal}])` | 같은 회원의 몸 상태만. 관리 종료 상태는 새로 넣을 수 없음(이미 연결된 것은 유지). 통째로 바꿈 |
| `share_exercise` / `unshare_exercise` | 내가 등록한 원본만, 부위 1개 이상 필요. 복사본은 공유 불가. 공유 취소해도 이미 가져간 복사본은 남음 |
| `import_exercise(source)` | 다른 센터의 공유 동작만. 내 센터 소유 복사본(+부위) 생성, 원작자 +1점. 재시도는 같은 복사본을 돌려주고 점수 없음 |
| `data_v7_auto_no_show(day)` | 지난 '예정' 예약을 노쇼로. **관리자 전용**(anon·authenticated 실행 불가). 예약 작업 연결은 다음 단계 |

플랜에 가져온 복사본이 처음 쓰이면 원작자 +2점(트리거). `(가져오기 #, 사유)` 가 UNIQUE라 같은 근거로 두 번 지급되지 않는다.

## 4. 불변조건과 검증

`tests/data-v7.test.mjs` 15개 — 합성 데이터.

- **소유권:** 운동은 플랜·예약과 같은 회원(복합 FK). 플랜 대상은 같은 회원의 몸 상태만. 신체 측정·평가·관리·플랜 대상·공유는 본인 것만. 포인트 원장은 본인 것만 보임.
- **원자성:** 가져오기(복사본 + 부위 + 가져오기 기록 + 포인트)는 한 함수 = 한 거래. 키 교체와 RPC 수정도 한 마이그레이션.
- **멱등성:** 같은 날 측정 재전송 · 같은 공유 · 같은 가져오기 · 같은 대상 목록 → 추가 기록이나 추가 포인트 없음. 노쇼 자동 처리 재실행 0건.
- **권한 실패:** anon 은 새 테이블 7개 · 강사 RPC 접근 불가. 공유 칸 직접 UPDATE 는 거절(`exercise_share_rpc_only`). 다른 센터 원본으로 플랜을 만들면 거절(`exercise_not_in_center`).
- **백필:** v7 이전 상태에 데이터를 넣고 적용 → `workouts.member_id` 채움, 해결된 몸 상태는 관리 종료, 경과 첫 줄, 운동 확인 사본.
- **롤백:** rules.down → expand.down 후 스키마(칸 · 제약 · 인덱스 · 함수 본문 · 트리거 · 정책)가 v7 이전과 정확히 같음. v7 전용 데이터(연기 예약 등)가 있으면 rules.down 이 멈추고 아무것도 지우지 않음.

설계 단계 시뮬레이션(연습용 DB, 한글 이름 스키마): 기존 시나리오 100개 21,522회 호출 · 공유 시나리오 100개 14,421회 호출, 예상과 다른 결과 0건.

`npm run verify`: `node --test` 443개 중 실패 1개 — `data-v2-metrics` 의 주 시작일 기대값(`2026-11-23` 고정)이 오늘 날짜에 따라 어긋나는 **기존 실패**이며 이 변경 전 브랜치에서도 같다. `tsc --noEmit` 통과, `eslint` 오류 0(기존 경고 10).

## 4-1. Supabase 기준 점검 (splinter 린터 · best-practices)

Supabase 공식 데이터베이스 린터(splinter, Supabase Advisor 와 같은 규칙 32개)를 로컬에서 Supabase 기본 권한을 흉내 낸 상태로 돌려, v7 이전 대비 새로 생긴 항목만 봤다. 재실행: `scripts/db-lint/run-splinter.mjs`.

| 점검 | 결과 |
| --- | --- |
| 외래키 인덱스(0001) | 1차 14건 → 인덱스 추가 · 중복 FK 제거 후 **0건** |
| 같은 역할의 permissive 정책 중복(0006) | 공유 동작 정책을 기존 공개 동작 정책에 합쳐 **증가 0** |
| RLS `auth.uid()` 행마다 평가(0003), search_path 고정(0011), RLS 꺼진 테이블(0013), anon 이 실행 가능한 SECURITY DEFINER(0028) | **새 항목 0** |
| 로그인한 강사가 실행 가능한 SECURITY DEFINER(0029, WARN) | 새 RPC 7개 — **의도한 것**. 기존 강사 RPC 34개와 같은 방식이고, 함수 안에서 `auth.uid()` 소유권을 확인한다 |
| 쓰이지 않은 인덱스(0005, INFO) | 새 인덱스 18개 — 빈 DB 라 조회 기록이 없어서 나오는 정상 항목 |

권한 재확인: 새 테이블 7개는 anon 읽기 · 강사 직접 쓰기 불가, v7 RPC 는 anon 실행 불가, 내부 함수(`data_v7_*`)는 강사도 실행 불가.

점검 뒤 바꾼 것:
- **중복 관계 제거:** 신체 측정 · 몸 상태 경과 · 플랜 대상의 `trainer_id → auth.users` FK 를 뺐다. 소유는 이미 `(member_id, trainer_id) → members`, `(homework_id, trainer_id) → homework` 복합 FK 가 묶고 있고, 강사 계정 삭제도 그 경로로 함께 지워진다.
- **인덱스:** 복합 FK 순서와 같은 인덱스(운동 · 몸 상태 경과 · 플랜 대상 · 신체 측정), 동작 작성자 · 원본, 운동 확인자, RLS 가 거르는 `trainer_id`.
- **정책:** 동작_부위 정책의 센터 함수를 `(SELECT …)` 로 감싸 쿼리당 한 번만 평가.

## 4-2. 흐름 시뮬레이션 (실제 마이그레이션 + 실제 RPC)

`scripts/data-v7-sim/flow-sim.mjs` — 전체 마이그레이션을 PGlite 에 올리고, Supabase 기본 권한을 흉내 낸 상태에서 가상 PT 센터를 몇 주씩 돌린다. 시계를 가상으로 흘려 DB 의 `now()` 도 함께 움직인다. 원장은 `authenticated`, 회원은 토큰(`anon`)으로 **앱이 부르는 RPC 만** 호출한다. 호출마다 "규칙상 성공/거절"을 따로 계산해 DB 결과와 맞추고, 끝나면 테이블 사이 연결 28개와 RLS 격리를 전수 검사한다.

| 항목 | 결과 |
| --- | --- |
| 시나리오 | 100개 (센터 306 · 원장 404 · 회원 1,439, 평균 8주) |
| RPC 호출 | 140,249회 (성공 114,198 · 의도된 거절 20,472) |
| 예상과 다른 결과 | **0** |
| 연결 · 격리 전수 검사 29개 | **위반 0** |

다룬 흐름: 몸 상태 등록 → 수업 예약 → 사전 체크 → 수업 마무리(새 플랜 + 대상 몸 상태) → 회원 숙제 기록(재전송 · 늦은 기록 · 통증 · 저림) → 원장 확인 · 위험 알림 → 다음 플랜, 결석 · 연기 · 취소 · 노쇼 자동 처리, 같은 날 수업 2번(181건), 몸 상태 평가 · 관리 종료, 신체 측정, 동작 공유 · 가져오기 · 포인트, 그리고 일부러 섞은 잘못된 요청(남의 기록 확인, 남의 플랜 대상 변경, 옛 링크, 미래 날짜, 관리 종료 후 평가 등).

**시뮬레이션이 찾아서 고친 것 (`20261215010000` 에 반영, 테스트 추가)**

| 문제 | 고친 뒤 |
| --- | --- |
| 결석 · 연기 예약을 마무리하면 거절 사유 대신 **예외**가 남 (앱에는 알 수 없는 오류) | `complete_lesson_with_plan` 이 `invalid_status` 로 깔끔히 거절 |
| 새 플랜으로 바뀐 뒤 **옛 링크로 끝난 날 이후를 기록할 수 있음** → 기록이 플랜 기간 밖으로 (3개 시나리오에서 45건) | `submit_workout` 이 `plan_ended` 로 거절. 끝난 날까지는 기록 가능. 앱 문구 추가 |
| 수업 마무리 플랜에 남의 센터 동작을 넣으면 **예외** | `invalid_plan` 으로 거절 |

**제품 판단 2건 — 결정 후 `20261215020000_data_v7_link_and_alert_rules.sql` 로 반영 (2026-12-17)**

| 관찰 (반영 전) | 결정 · 반영 | 반영 후 시뮬레이션 |
| --- | --- | --- |
| 숙제 기록 시도의 18%(6,503 / 36,511)가 `expired` — 플랜은 진행 중인데 21일 링크가 먼저 만료 | **링크는 플랜을 따라간다.** 진행 중 플랜 링크는 만든 날부터 최소 180일, 플랜이 끝나면 종료일 + 7일까지. 회수된 링크는 그대로. `homework` 트리거로만 맞추고 RPC 는 그대로 | 진행 중 플랜 기록의 `expired` **0건** (36,156회 중). 끝난 지 7일 넘은 옛 링크만 `expired` |
| 통증 · 저림을 고쳐 다시 보내도 위험 알림이 남음(53건) | **알림은 지우지 않고 "회원이 정정함" 표시.** `risk_alerts.corrected_at` 추가, 다시 조건이 맞으면 표시 해제. 원장 확인 목록의 알림 버튼을 옅은 색 + "회원이 정정함" 으로 | 정정 표시 = 지금 값이 알림 조건에 안 맞음, **위반 0** (52건 표시) |

반영 후 다시 돌린 결과: 시나리오 100개, 141,434회 호출, 예상밖 0, 연결 · 격리 검사 31개 위반 0.
기존 테스트 2개(`data-v2-workout`, `data-v2-loop-ui`)는 "진행 중 플랜의 만료" 대신 "끝난 지 10일 된 플랜의 만료"로 만료를 만들도록 바꿨다.

## 5. 운영 적용 전 점검 (2026-12-15, 집계만 조회)

운영(`qqlztmckqvyhbbnqwoft`, PostgreSQL 17.11)에서 읽기 전용 집계로 확인: 플랜 없는 운동 0, 플랜·예약 회원 불일치 0, 예약당 수업 2줄 이상 0, 몸 상태 0, 센터 동작 0, 공통 라이브러리 이름 중복 0, 알 수 없는 예약 상태 0. → 백필과 키 교체가 막힐 데이터 없음.

**운영 적용은 하지 않았다.** 사용자가 PR 확인 후 별도로 요청하면 적용한다. 순서:

1. 적용 전 백업 스키마(`backup_20261215`)에 바뀌는 테이블 사본.
2. `execute_sql` 로 `20261215000000` → `20261215010000` 순서 실행, `schema_migrations` 에 파일명 그대로 기록(이력 = 저장소 파일 1:1).
3. 오류·중복이 나오면 즉시 멈추고 rules.down → expand.down.
4. 확인: 함수 본문 md5 = 저장소, 행 수 불변, 새 테이블 RLS · anon 권한, Advisor.

## 6. 남은 일 (다음 단계)

- **앱 전환:** 몸 상태 화면(관리 상태 · 경과 그래프), 플랜 만들 때 대상 몸 상태 고르기, 신체 측정 입력, 출석 상태 결석 · 연기 버튼, 동작 공유 · 가져오기 · 포인트 화면.
- 앱 전환 뒤 정리(contract): `workouts.reviewed_*` → `workout_reviews` 로 일원화, `member_conditions.resolved_on` · `severity` 의 역할 정리.
- `data_v7_auto_no_show` 를 매일 돌릴 예약 작업(pg_cron 또는 Edge Function) — 운영 적용 결정 필요.
- 포인트로 무엇을 줄지(메리트)는 제품 결정 사항. 지금은 기록만 한다.
