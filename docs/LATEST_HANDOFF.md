# 운동숙제 최신 핸드오프

> 문서 상태: **현재 진행 상태 전용**  
> 갱신일: 2026-12-15  
> 제품 정책은 `PRODUCT_BASELINE.md`, 데이터 기준은 `DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md`가 우선한다.

## 2026-12-15: 데이터 v7 — ERD v7(19개 논리 테이블) DB 구축 1단계 — **구현됨 · 로컬 검증됨 · 운영 미적용 · 앱 미전환**

- 상세: `docs/DATA_V7_ERD_MIGRATION_2026-12-15.md`. ERD 그림 `docs/assets/data-v7/erd-v7.png`.
- `20261215000000_data_v7_expand.sql`(덧붙이기만) + `20261215010000_data_v7_rules.sql`(키 교체 + 그 키를 쓰는 RPC 4개 수정 + 새 RPC 7개). 롤백 2개.
- 새 테이블 6개: `member_body_measurements`, `member_condition_progress`, `plan_target_conditions`, `workout_reviews`, `exercise_imports`, `trainer_point_ledger`(+뷰 `trainer_points`). 기존 테이블은 칸 · 제약 · 트리거만 추가.
- 규칙: 운동은 플랜 · 예약과 같은 회원(복합 FK), 숙제 하루 1줄 · 수업 예약당 1줄(같은 날 2번 가능), 이전 플랜 종료일은 마지막 기록일보다 앞당기지 않음, 통증 +3 알림은 5점 이상, 출석에 결석 · 연기, 몸 상태는 관리 상태 + 경과, 플랜에는 우리 센터 + 공통 라이브러리 동작만, 동작 공유 · 가져오기 · 포인트.
- 지금 앱이 부르는 RPC 이름 · 인자 · 응답은 그대로. 새 칸은 트리거로 채움(`workouts.member_id`, `workout_reviews`, `care_state`, 경과).
- 검증: `tests/data-v7.test.mjs` 15개 통과(백필, 같은 회원 FK, 같은 날 수업 2번, 플랜 종료일, 통증 알림, 출석 상태 · 노쇼, 신체 측정, 몸 상태 경과 · 관리 · 플랜 대상, 공유 · 가져오기 · 포인트 멱등, anon 차단, 롤백 후 스키마 동일 · v7 전용 데이터 있으면 롤백 중단). 기존 data v2 테스트는 `TRUNCATE member_conditions` 에 CASCADE 만 추가. `npm run verify` 중 `node --test` 실패 1개는 날짜 고정 기대값 때문인 기존 `data-v2-metrics` 실패(변경 전에도 같음), `tsc` 통과, `eslint` 오류 0.
- Supabase 린터(splinter) 점검: FK 인덱스 · 정책 중복 · RLS · search_path 새 항목 0 (`scripts/db-lint/run-splinter.mjs`).
- 흐름 시뮬레이션(`scripts/data-v7-sim/flow-sim.mjs`): 실제 마이그레이션 + 실제 RPC 로 시나리오 100개, 140,249회 호출, 예상밖 0, 연결 · 격리 검사 29개 위반 0. 시뮬레이션이 찾은 3건(결석·연기 마무리 예외, 옛 링크로 플랜 기간 밖 기록, 남의 센터 동작 플랜 예외)을 고치고 테스트 추가. 제품 판단 2건은 2026-12-17 반영(`20261215020000`): 링크는 플랜을 따라감(진행 중 180일↑, 종료 후 7일), 정정된 기록의 알림은 지우지 않고 "회원이 정정함" 표시. 반영 후 100개 재실행 141,434회 · 예상밖 0 · 위반 0.
- 운영 점검(읽기 전용 집계): 막힐 데이터 0건. **운영 DB에는 적용하지 않았다** — 사용자 요청 시 문서의 적용 순서대로.
- 남은 일: 앱 화면 전환, `workouts.reviewed_*` · `resolved_on` 정리(contract), 노쇼 자동 처리 예약 작업, 포인트 보상 결정.

## 2026-12-09: 기본 운동 카탈로그 시드 + 백필 연결 + 원장 RPC anon 권한 회수 — **구현됨 · 로컬 검증됨 · 운영 적용됨 (DB)**

- **상태: 운영 적용됨(DB만).** 사용자 명시 요청. 운영 프로젝트(`qqlztmckqvyhbbnqwoft`)에 `execute_sql` 로 두 파일을 순서대로 실행하고 `schema_migrations` 에 파일명 그대로 기록했다. 이력 24행 = 저장소 `supabase/migrations/*.sql` 24개(1:1, diff 없음). 오류·중복 0건이라 롤백 미실행.
- `supabase/migrations/20261209040000_exercise_catalog_seed.sql`
  - 코드 기본 운동 목록(`lib/exercises/catalog.ts` `seedRecords` ← `lib/seed-exercises.ts`) 40개를 `exercise_catalog` 에 published·content_version 1 로 넣는다. `exercise_catalog_version_guard` 가 요구하는 검토 칸을 채운다(`source_note '기존 기본 운동 목록'`, `reviewed_by 'seed-import:lib/exercises/catalog.ts'`, `reviewed_at 2026-12-09T00:00Z`). aliases/tags/equipment·기본 반복/유지 시간은 seedRecords 규칙과 같다. `(name, content_version)` ON CONFLICT DO NOTHING.
  - **매핑:** 기존 스냅샷의 `exercise_id` 는 `seed-17` 같은 문자열이라 UUID 카탈로그와 id 로는 연결되지 않는다(기존 백필 A단계가 0건이던 이유). 그래서 이름으로 연결한다 — ① 시드 스냅샷 name 일치 ② 정규화 이름 일치(`Bird Dog`=`Bird-Dog`) ③ 괄호 앞 기본 이름 일치(`글루트 브릿지 (Glute Bridge)`→`글루트 브릿지`). 같은 순위 후보가 둘 이상이면 연결하지 않고, 한 숙제 안 중복 연결은 막는다.
  - **백필 재실행:** `20261209020000` B~E 를 다시 돌리고(멱등), 동작별 결과가 없는 v1 제출은 `snapshot.exercises[].id`(= homework_items.id) + `result` 로 옮긴다(`completed = result = 'complete'`).
  - 롤백 `rollback/20261209040000_exercise_catalog_seed.down.sql`(시드 행과 그 행을 가리키는 운동 상세 삭제, 동작 매핑은 FK SET NULL).
- `supabase/migrations/20261209050000_revoke_anon_trainer_rpc.sql` — 원장 전용 7개(`complete_lesson_with_plan`·`review_workouts`·`ack_risk_alert`·`upsert_member_condition`·`resolve_member_condition`·`stop_plan_item`·`get_member_renewal_metrics`)에서 `anon` EXECUTE 회수. 회원 토큰 경로(`submit_workout`·`save_lesson_precheck`·`open_homework_loop`)와 authenticated 권한은 그대로. 롤백 `rollback/20261209050000_revoke_anon_trainer_rpc.down.sql`.
- **운영 결과**
  - 카탈로그 40행, 내용 지문(md5) 로컬 PGlite 와 운영 일치 `f5e00792d2efd0bcba8b5094b98d04fa`.
  - 동작 매핑 0 → 29건(7개 이름). 미매핑 12건은 기본 목록에 없는 이름(`QA 브릿지`·`점프스쿼트`·`바벨 런지`·`덤벨 런지`·`브릿지`·`버그`·`푸시→런`·`푸시업 (전완 대고)`·`푸시업 플러스`·`햄스트링 스트레칭`·`짐볼 시티드 햄스트링 스트레칭`) — 짧은 일반 이름은 일부러 연결하지 않았다.
  - `data_v2_backfill_check()` → **`ok: true`** (submissions 5, home_workouts 5, item_results 6, workout_items 0 → **6**, item_results_unmapped 1(`QA 브릿지`), item_results_missing_item 0, discomfort_missing_pain 0, submissions_missing_workout 0).
  - 운동 상세 6건: 데드버그 3(통증 1·1·6), 버드독 1, 글루트 브릿지 1, 힙 힌지 드릴 1(v1 제출, 완료·통증 4). 위험 알림 0(7점 이상·저림 없음).
  - 중복 0건: workout_items `(workout_id, exercise_id)`, homework_items `(homework_id, exercise_id)`, exercise_catalog `(name, content_version)`. 백필 INSERT 재실행 0행 추가.
  - 원본 행 수 불변: members 3, homework 18, homework_items 41, submissions 5, item_results 6, logs 10.
  - 권한: 7개 함수 anon=false·authenticated=true, 회원 경로 3개 anon=true. anon 으로 `get_member_renewal_metrics` 호출 시 `permission denied for function`. 회원 경로 잘못된 토큰은 `not_found`. Advisor `anon_security_definer_function_executable` 17 → 10(남은 10개는 모두 토큰 기반 회원 경로로 의도된 공개).
- **앱 영향:** 수업 마무리 시트의 동작 검색(`searchExercises`)이 이제 40개 카탈로그에서 결과를 낸다. 기존 숙제 출제 피커(`ExercisePicker`)는 재활 마스터 목록을 그대로 쓰며(`loadExerciseRecords` 는 import 만 있고 호출되지 않음) 기본 세트 수 등은 바뀌지 않았다. 그래서 기존 출제 드로어로 만든 새 숙제는 카탈로그에 자동 연결되지 않는다(연결은 수업 마무리 시트 경로).
- 검증: 새 `tests/data-v2-catalog-seed.test.mjs` 7개(시드 행·검토 칸, 이름 매핑 3규칙·모호 이름 미연결, 백필 ok·통증 값, 멱등 재실행, Supabase 기본 권한 모델링 후 anon 회수·authenticated 유지·회원 경로 유지, 두 롤백 후 재적용). `npm run verify` 통과 — `node --test` 432개(실패 0·skip 43), `tsc --noEmit`, `eslint`(오류 0).
- **미검증·남은 일:** 실제 로그인 원장 화면·회원 링크의 실환경/카카오톡 인앱 확인. 평가 동작(`is_assessment`)·측정 단위는 시드에 없어 "4주 평가 동작"·측정 개선 그래프는 비어 있다(평가 동작 지정은 별도 결정). 미매핑 12건을 카탈로그에 넣을지·기존 출제 피커를 카탈로그 UUID 로 연결할지 결정 필요.

## 2026-12-09: 데이터 v2 1~3단계 운영 Supabase 적용 — **운영 적용됨 (DB) · 실제 로그인 원장/회원 실기기 흐름 미검증**

- **상태: 운영 적용됨(DB만).** 사용자 명시 요청에 따라 운영 프로젝트(`qqlztmckqvyhbbnqwoft`)에 `execute_sql` 로 저장소 파일을 순서대로 실행했다(`apply_migration` 미사용). 적용 순서: `20261201120000_member_link_check_and_live_events` → `20261209000000_data_v2_expand` → `20261209010000_data_v2_rpc` → `20261209020000_data_v2_backfill` → `20261209030000_data_v2_loop_ui`. 오류·중복 0건이라 롤백은 실행하지 않았다.
- **이력 정합:** `supabase_migrations.schema_migrations` 의 어긋난 `20261205161916`(homework_items_twenty)을 `20261120120000` 으로 고쳤다. 이력 22행이 `supabase/migrations/*.sql` 22개 파일명(version_name)과 1:1 일치(diff 없음).
- **전사 검증:** 적용한 모든 함수 본문 `md5(prosrc)` 가 저장소 파일 본문 MD5와 일치(RPC 14개·`data_v2_current_center`·`data_v2_backfill_check`·`open_homework_loop`). 트리거 3개(`data_v2_mirror_submission`·`data_v2_mirror_item_result`·`data_v2_apply_live_pain`) 존재.
- **백업:** 적용 전 `backup_20261209` 스키마에 기존 11개 테이블 사본(anon·authenticated 권한 없음). 적용 후 원본 행 수와 일치.
- **행 수(전 → 후):** members 3→3, profiles 1→1, homework 18→18, homework_items 41→41, homework_submissions 5→5, homework_item_results 6→6, homework_logs 10→10, lessons 0→0, exercise_catalog 0→0, session_notes 2→2, 열린 링크 5→5. 새 테이블: body_parts 13(시드), workouts 5(백필), workout_items 0, centers·exercise_body_parts·member_conditions·risk_alerts·요청 원장 2개 모두 0.
- **중복 0건:** workouts `(homework_id, performed_on, kind)`, `(homework_id, request_id)`, workout_items `(workout_id, exercise_id)`, homework_items `(homework_id, exercise_id)`, risk_alerts `(workout_item_id, reason)`, homework token. 백필 INSERT 재실행 시 0행 추가(멱등).
- **백필 한계(의도된 건너뜀):** 운영 `exercise_catalog` 가 비어 있어 동작→카탈로그 매핑 0건 → workout_items 0, `data_v2_backfill_check().ok = false`(사유: `item_results_unmapped 6`, `discomfort_missing_pain 5` — 통증을 붙일 동작 줄이 없음). `submissions_missing_workout 0`. 카탈로그를 채운 뒤 백필을 다시 실행하면 이어서 채워진다(멱등).
- **보안 점검:** public 테이블 RLS 꺼진 것 0, 내부 함수(`data_v2_raise_risk_alerts`·미러 트리거·`data_v2_backfill_check`·`data_v2_plan_request_id`) anon/authenticated 실행 불가, 요청 원장 테이블 anon/authenticated SELECT 불가, 백업 스키마 USAGE 불가, SECURITY DEFINER 함수 전부 `search_path` 고정. anon 으로 `homework` 직접 SELECT 시 permission denied 확인.
- **남은 보안 메모(→ 같은 날 `20261209050000` 으로 해결):** Supabase 기본 권한 때문에 강사 전용 RPC 7개(`complete_lesson_with_plan`·`review_workouts`·`ack_risk_alert`·`upsert_member_condition`·`resolve_member_condition`·`stop_plan_item`·`get_member_renewal_metrics`)에 anon EXECUTE 가 남아 있다. 함수 안 `auth.uid()` 검사로 anon 호출은 모두 `unauthorized` 를 돌려줌을 실측했다(쓰기 0). 방어 심층화를 위해 `REVOKE EXECUTE … FROM anon` 후속 마이그레이션을 권장(저장소 파일로 추가 후 적용). Advisor 의 `auth_leaked_password_protection` 경고는 기존 설정 사항.
- **함수 응답(쓰기 없음):** `open_homework_loop` — 잘못된·빈 토큰 `not_found`, 만료 토큰 `expired`, 유효 토큰 `success:true` 키 `nextLesson/plan/recent/success/trainerComment`(동작 2개, 몸 상태·전화번호 미노출). `submit_workout`·`save_lesson_precheck` 잘못된 토큰 `not_found`, `request_id` 없음 `invalid_request_id`.
- **미검증·남은 일:** 실제 로그인 원장 화면(수업 완료 시트·확인할 기록·지표 그래프)과 회원 링크 새 경로의 실환경·카카오톡 인앱 실기기 확인. 운영 `exercise_catalog` 시드 또는 기존 숙제 동작 매핑 방안 결정. anon EXECUTE 회수 마이그레이션.

## 2026-12-09: 데이터 v2 3단계 — 운동 루프 화면 연결 — **구현됨 · 로컬 검증됨 · 프로덕션 데모 경로 실환경 검증됨 (운영 DB 미적용)**

- **상태: 구현됨 · 로컬 검증됨 · 프로덕션 배포됨.** PR #15 squash 머지(`091b497`) → Vercel 프로덕션(`https://instructor-sync-three.vercel.app`) 배포 성공(`Deployment has completed`). 배포된 실서비스에서 체험 경로(`/demo`, `/h/demo-token`)의 루프 전체를 390×844 로 다시 실행해 확인했다. `docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md` §4(운동 루프 화면)를 1단계 RPC 위에 연결했다. 화면·카톡 문구에서 "처방"을 쓰지 않고 "숙제·오늘의 운동·운동 플랜"으로 통일했다.
- **운영 Supabase 미적용.** 1~3단계 SQL(`20261209000000`, `...010000`, `...020000`, `...030000`) 모두 운영 DB에 없다. 그래서 배포된 앱에서 로그인 원장이 보는 새 영역은 (a) 수업 완료 시트가 "기존 방식으로 수업 완료" 안내 + 기존 흐름(complete_lesson → 숙제 출제 드로어)으로 되돌아가고, (b) 홈 "확인할 기록" 영역이 숨는다. 회원 링크는 사전 체크 카드·원장 한마디가 빠지고 기존 제출 경로(`submit_homework_feedback_v2`)로 동작한다. **데모 `/demo`·`/h/demo-token` 은 DB 없이 전체 루프가 돈다.**
- ① 사전 체크: `/h/[token]` 상단 "오늘 수업 전 체크" 카드 — 다음 예정 수업이 **24시간 안**일 때만(`open_homework_loop` 판정). 컨디션 3택(좋아요/그럭저럭/안 좋아요) + 안 좋을 때만 통증 0·2·4·6·8·10 → `save_lesson_precheck`. 저장 후 "그럭저럭이에요 · 통증 4점 · 원장님께 전달됐어요"와 "다시 고르기".
- ③ 수업 완료 + 숙제: 스케줄 수업 상세의 "수업 완료하고 숙제 내기"가 새 `LessonLoopSheet`를 연다 — 지난 숙제 동작 기본 체크("오늘 한 동작") + 동작 검색 추가 + "숙제로 보낼 동작 1~3개" + 주기(매일·격일·주 3회) + 4주 평가 동작 측정값 + 회원 몸 상태 메모(`upsert_member_condition`) → `complete_lesson_with_plan` 한 번으로 수업 완료·수업 운동 줄·새 플랜·이전 플랜 종료. 성공하면 기존 형식의 카톡 문장과 `/h/[token]` 링크를 보여 주고 복사 버튼을 준다. 데모에서는 같은 시트가 브라우저 상태에만 반영된다.
- ④ 회원 완료 설문: 기존 피드백 화면을 확장 — **동작별 완료/못함** 체크(자동 판정 기본값, 직접 수정 가능) + 체감 3택(**괜찮았어요·약간 불편·많이 아픔**) + 불편·아픔일 때만 부위 4택·통증 0~10·**저림 스위치** → `submit_workout`(동작별 기록·위험 알림) 후 기존 제출 RPC도 함께 호출해 숙제 상태·로그 화면 호환 유지(트리거가 `ON CONFLICT DO NOTHING` 이라 중복 없음). 동작→카탈로그 매핑이 없으면 기존 경로만 쓴다. **통증 7점 이상 또는 저림이면 "즉시 중단하고 의료기관 진료를 권고합니다" 경고**를 입력 화면과 완료 화면에 띄운다. 원장이 남긴 한마디(`trainer_comment`)는 요약 화면 "지난번 원장님 확인" 카드로 보인다.
- ⑤ 원장 피드백: `/app` 홈 상단 "확인할 기록" — 예외 우선 정렬(미확인 위험 알림 → 통증 7점·저림·많이 아픔 → 일반), 행마다 자세히(동작별 완료·통증·회원 메모)·1탭 확인, 위험 알림은 사유별 "확인" 버튼(`ack_risk_alert`), 정상 완료는 한마디 프리셋(3종)을 고르고 "정상 완료 N건 확인" 1탭 일괄(`review_workouts`), 2일 넘게 기록 없는 회원 목록. 수업 준비 화면(`/app/session/[memberId]`)에는 "지난 수업 이후 기록"(수업/집 운동, 완료 수, 통증·저림, 확인 여부)을 붙였다.
- SQL 추가: `supabase/migrations/20261209030000_data_v2_loop_ui.sql` — `open_homework_loop(p_token)` 읽기 전용(SECURITY DEFINER, anon 허용). 플랜 동작(`exercise_id`·측정 단위·평가 여부·주기·중단일), 24시간 내 다음 수업과 사전 체크 값, 이 플랜의 최근 원장 한마디, 최근 30일 집 운동 요약만 돌려준다. `member_conditions`·다른 회원 데이터는 넣지 않는다. 롤백 `supabase/migrations/rollback/20261209030000_data_v2_loop_ui.down.sql`.
- 파일: `lib/loop-types.ts`(공용 타입·라벨·예외 우선 정렬), `lib/loop-schemas.ts`(Zod), `lib/loop-server.ts`(RPC 호출·마이그레이션 미적용 감지·확인 목록 조회·수업 후보 동작), `app/actions/loop.ts`(Server Actions), `components/member/PrecheckCard.tsx`, `components/review/ReviewQueueSection.tsx`, `components/schedules/LessonLoopSheet.tsx`, `lib/demo-loop.ts`(체험 모드 localStorage 루프 저장소). 수정: `app/h/[token]/page.tsx`·`MemberHomeworkContainer.tsx`, `components/homework/MemberHomeworkClient.tsx`, `components/schedules/ScheduleScreen.tsx`, `app/app/page.tsx`, `app/app/session/[memberId]/page.tsx`, `components/demo/DemoScheduleScreen.tsx`, `lib/types.ts`(`HomeworkItem.exerciseId`).
- 디자인(`playbooks/ui-craft.md`): 그라데이션·장식 배지 없음, 카드 대신 `bg-subtle` 톤과 여백, 코발트 `#2563EB`는 회원 설문·"4주 평가 동작"/"다시 고르기" 같은 한 지점에만, 숫자는 `tabular-nums`, 한국어 `keep-all`(제목·버튼), 모든 버튼 `min-h-11` 이상(44px), 모션은 `transform`/`opacity`만(`active:scale-[0.97~0.98]`), 하단 시트는 `100dvh`·safe-area 반영. 색만으로 뜻을 전하지 않도록 부위·사유·확인 여부를 글자로 병기.
- 검증: `node --test` 425개(새 `tests/loop-queue.test.mjs` 4개, `tests/data-v2-loop-ui.test.mjs` 6개 포함, 실패 0·skip 43), `tsc --noEmit`, `eslint`(오류 0), `next build` 통과. 로컬 프로덕션 빌드(`next start`)에서 Playwright 390×844 로 체험 loop 전체를 실행 — `/demo` 확인할 기록(위험 알림 2건) → 프리셋+1탭 일괄 확인 → 김선영 수업 마무리 시트(동작 2개 숙제) → 카톡 문장 → `/h/demo-token` 사전 체크 저장 → 운동 9세트 → 설문(많이 아픔·허리 8점·저림) → 안전 안내 → 제출 → `/demo` 에 그 기록이 위험 알림으로 올라옴. 콘솔 오류 0, 가로 넘침 0(`scrollWidth=390`).
- 캡처(모두 **배포된 프로덕션** 실화면, 390×844): `screenshots/data-v2-loop-2026-12-09/` — `01-demo-review-queue`·`01b`·`01c`(1탭 확인), `02`~`04`(수업 마무리·숙제·카톡 문장), `05`~`07`(사전 체크), `08`~`10`(설문·통증·안전 안내), `11`(완료), `12`(원장 확인 목록에 반영), `loop-demo.webm`(루프 실행 영상).
- **미검증·남은 일**: 운영 DB 마이그레이션 적용(별도 승인) 후 실제 로그인 원장 화면·실제 회원 링크·실기기(카카오톡 인앱) 확인 — 지금 배포된 앱에서 그 경로는 위 폴백 상태다. 체험 모드는 브라우저(localStorage)에만 저장되는 시연용이라 발표 영상도 "데모 모드"임을 밝혀야 한다(운영 저장 아님). 회원 설문의 통증 한 벌은 첫 동작 기록에 붙인다(설문 UI가 1벌이기 때문 — 동작별 통증 입력은 다음 단계). 사전 체크는 회원 링크 토큰의 회원·가장 가까운 수업 기준이라 수업이 여러 개면 첫 수업에만 붙는다. 캘린더/홈 외 화면(회원 상세 요약 탭)은 2단계 그래프 그대로다.

## 2026-12-09: 데이터 v2 2단계 — 회원 상세 요약 탭 재등록 지표 그래프 4종 — **구현됨 · 로컬 검증됨 (운영 DB 미적용)**

- **상태: 구현됨 · 로컬 검증됨.** `docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md` §5(그래프) 구현. 데이터는 1단계의 `get_member_renewal_metrics`(SECURITY DEFINER, 강사 전용)만 쓴다. **운영 Supabase 에는 두 마이그레이션 모두 미적용**이라, 배포된 앱에서 실제 로그인 원장이 요약 탭을 열면 지표 패널이 오류 상태로 보인다(수업·숙제 기록과 기존 화면은 그대로).
- 화면: `app/app/members/[id]/page.tsx` 요약 탭에서 **수업 전 브리핑 카드 바로 아래**에 `RenewalMetricsPanel` 배치 — KPI 2×2(통증 변화 `7 → 3 · −57% · 나아짐`, 4주 이행률, 출석률, 원장 확인 수), 통증 추이 선(0~10, 기록 많은 부위 최대 2개 + `부위 미기록` 레거시 선, `kind='class'` 날짜 세로 점선, 마지막 값 라벨), 최근 8주 주간 이행률 막대(현재 주만 코발트), 측정 개선(평가 동작별 첫→최근, 목표 점선, `better_direction` 으로 좋아짐/나빠짐). 기록이 1건 이하면 "숙제 기록이 2번 이상 쌓이면 변화 그래프가 그려져요" 빈 상태, 조회 실패 시 다시 시도 버튼이 있는 오류 상태, 로딩 스켈레톤.
- 기존 `MemberProgressPanel`(목표·재평가 직접 입력)은 삭제하지 않고 요약 탭 새 패널 아래 `<details>` 로 옮겼다. 측정 개선이 있으면 접힌 채로, 없으면 펼친 채로 나온다. '기록' 탭에는 가져온 기존 기록만 남는다.
- 파일: `lib/renewal-metrics.ts`(Zod 응답 스키마 + 부위·단위·변화율·빈 상태·개선 판정 등 순수 계산), `lib/renewal-metrics-data.ts`(RPC 호출·응답 검증), `components/member-progress/useRenewalMetrics.ts`(TanStack Query, 서버 상태를 Zustand 로 복사하지 않음), `components/member-progress/RenewalMetricsPanel.tsx`, `components/member-progress/charts/{KpiTile,LineChart,WeeklyBars}.tsx`(SVG 직접 구현, 새 차트 라이브러리 없음).
- 데모(로그인 없이): `lib/demo-seed.ts` 에 4주 합성 지표(`DEMO_RENEWAL_SEEDS`, 김선영 통증 7→3·이행률 85%·ROM 90→120°, 최영자 18→12초)를 추가하고 `app/demo/members/[id]` 요약 탭(`components/demo/DemoMemberSummary.tsx`)을 만들었다. 회원 카드에 "요약 탭 · 재등록 지표 그래프" 링크가 붙는다. 이서연(신규)은 빈 상태 확인용.
- 디자인: `playbooks/ui-craft.md` 기준 — 그래디언트·장식 배지 없음, 카드 대신 톤(bg-subtle)과 여백으로 구획, 숫자 `tabular-nums`, 한국어 `keep-all`, 44px 터치 타깃, 코발트는 통증 1번 선·현재 주 막대·좋아짐 문구에만. 색만으로 뜻을 전하지 않도록 부위·판정을 글자로 병기.
- 검증: `npm run verify` 동등 실행 — `node --test` 415개(새 `tests/renewal-metrics.test.mjs` 7개 포함, 실패 0·skip 43), `tsc --noEmit`, `eslint`(오류 0, 기존 경고만), `next build` 통과. 로컬 프로덕션 빌드(`next start`)의 `/demo` 를 Playwright 390×844 로 확인 — 가로 넘침 0(`scrollWidth=390`), 콘솔 오류 0. 스크린샷 `screenshots/data-v2-graphs-2026-12-09/`.
- **미검증·남은 일**: 운영 DB 마이그레이션 적용(별도 승인) 후 실제 회원 데이터로 지표 확인, 로그인 상태의 `/app/members/[id]` 실화면·실기기 확인, 측정 `target` 은 저장 칸이 없어 계속 `null`(데모만 값 표시), 4단계 읽기 전환·수업 완료 시트·회원 설문 화면은 범위 밖.

## 2026-12-09: 데이터 v2 1단계 — DB 확장 · RPC · 백필 — **구현됨 · 로컬 검증됨 (운영 DB 미적용)**

- **상태: 구현됨 · 로컬 검증됨 (운영 DB 미적용).** `docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md` §1~§6, §7(테스트) 중 DB·RPC·백필·지표 함수까지. UI(§4 화면, §5 그래프)와 4단계 읽기 전환은 이번 범위가 아니다.
- SQL 3개(추가만, 기존 계약 불변):
  - `supabase/migrations/20261209000000_data_v2_expand.sql` — 신규 7개 테이블(`centers`, `body_parts`+시드 13개, `exercise_body_parts`, `member_conditions`, `workouts`, `workout_items`, `risk_alerts`), 기존 칸 추가(`profiles/members.center_id`, `lessons.precheck_*`, `homework.ends_on·plan_state`, `homework_items.exercise_id·주기·시작/중단일`, `exercise_catalog.center_id·measure_unit·better_direction·is_assessment`), RLS·권한.
  - `supabase/migrations/20261209010000_data_v2_rpc.sql` — `save_lesson_precheck`, `complete_lesson_with_plan`, `submit_workout`, `review_workouts`, `ack_risk_alert`, `upsert_member_condition`, `resolve_member_condition`, `stop_plan_item`, `get_member_renewal_metrics`, 위험 알림 규칙(`pain_high`·`pain_jump`·`numbness`), 기존 경로 이중 기록.
  - `supabase/migrations/20261209020000_data_v2_backfill.sql` — `homework_submissions`→`workouts`, `homework_item_results`→`workout_items`, 스냅샷→`homework_items.exercise_id`, 불편함·통증 로그→`pain_score`, 검증 함수 `data_v2_backfill_check()`.
  - 롤백: `supabase/migrations/rollback/20261209000000_data_v2_expand.down.sql`, `.../20261209010000_data_v2_rpc.down.sql`.
- **기존 RPC 계약 불변**: `open_homework`, `open_homework_checked`, `submit_homework_feedback(_v2)`, `create_homework(_v2)`, `report_homework_event`, `complete_lesson` 등의 정의·시그니처·응답을 바꾸지 않았다. 이중 기록은 기존 테이블의 AFTER INSERT 트리거(제출 1건 → 운동 줄, 동작 결과 → 운동 상세, 운동 중 '아파요' → 그날 통증)로만 붙였고, 트리거 실패는 삼켜 회원 제출 계약을 깨지 않는다. 테스트가 마이그레이션 전후 `pg_get_functiondef` 를 비교한다.
- 쓰기 경계: `workouts`·`workout_items`·`risk_alerts`·`member_conditions` 는 강사 SELECT 만 직접 허용하고 쓰기는 SECURITY DEFINER RPC 로만 연다(계획서 §2-3 보다 좁게). 회원(토큰)은 테이블에 접근하지 않는다. `member_conditions` 는 토큰 응답에 넣지 않는다.
- 검증(로컬 PGlite, 운영 DB 아님): `npm run verify` 통과 — `node --test` 408개(새 데이터 v2 테스트 32개 포함, 실패 0), `tsc --noEmit`, `eslint`(오류 0). 새 테스트 파일 `tests/data-v2-schema|workout|lesson-plan|metrics|backfill-rollback.test.mjs`(+`tests/data-v2-fixture.mjs`).
- 이번에 확인한 범위: 소유권(강사 교차 읽기/쓰기 거절, 토큰은 자기 숙제만), 원자성(`complete_lesson_with_plan` 중간 실패 시 수업·운동·플랜·패키지 무변화), 멱등성(같은 request_id 재시도 = 같은 응답·행 증가 없음, 다른 payload = `request_payload_conflict`), 제약(`exercise_not_in_plan`, `(homework, 날짜, 구분)` 중복 금지, 수업 줄 지도 트레이너 필수), 위험 알림 3종·중복 없음·확인 기록, `get_member_renewal_metrics` 손계산 일치(통증 변화·주간/4주 이행률·출석률·측정·확인 수), 백필 멱등 + 검증 함수, 롤백 후 신규 객체 제거·기존 RPC 호출 성공.
- **미검증·남은 일**: 운영 Supabase 적용(별도 승인), 실데이터 백필 결과 확인, 4단계 읽기 전환과 UI(수업 완료 시트·회원 설문·요약 탭 그래프), `member_conditions` 입력 화면. `get_member_renewal_metrics` 의 측정 `target` 은 저장 칸이 없어 `null` 로 내려간다(목표값 모델은 별도 결정).

## 2026-12-09: 데이터 v2 · 운동 루프 · 재등록 그래프 — 계획만 추가

- **계획(미구현)**: [`DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md`](DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md) — 13개 논리 테이블(운동 플랜→운동 How 2개, 신체 부위·회원 몸 상태·위험 알림 등)을 기존 스키마에 추가 방식으로 올리고, 수업 준비→수업 완료+숙제→회원 운동·설문→원장 피드백 루프와 회원 상세 요약 탭 재등록 지표 그래프를 구현하는 실행 순서·완료 기준.
- 코드·SQL 변경 없음. 운영 DB 적용 대상 아님.

## 2026-12-01: 회원 화면 0~8 이식 + 휴대폰 뒷자리 확인 + 운동 중 즉시 기록

- **구현됨·로컬 검증됨**: 회원 링크(`/h/[token]`) 진입 흐름 — 0 카카오톡 인앱이면 외부 브라우저 안내, 1-1 휴대폰 뒷자리 4자리, 1-2 버디 인사, 1-5 소리 확인(+안 들린다면 팝업), 2 오늘 운동 요약, 3 음성 코치 운동(올리고/내리고), 5 쉬는 시간(+30초), 6-1 아파요·6-2 질문 바텀시트, 7 좀 있다 할게요(이 기기에 이어하기 위치 저장), 8 완료(연속 일수). 1-3 동의, 1-4 모드 선택, 3-2 원장님 영상, 6-2 버디 자동 답변은 범위 밖.
- **SQL 추가·운영 미적용**: `supabase/migrations/20261201120000_member_link_check_and_live_events.sql` — `verify_homework_member_phone`(5회 실패 시 15분 잠금, 확인증은 sha256 해시만 저장), `open_homework_checked`(확인 전에는 숙제 내용 없이 회원 이름만, 통과 시 기존 open_homework 응답 + 본인 제출 일수), `report_homework_event`(아파요·질문을 homework_logs 에 즉시 기록, request_id 멱등, 숙제당 30건). 기존 `open_homework`·`submit_homework_feedback(_v2)` 계약은 바꾸지 않았다.
- 미적용 DB 에서는 앱이 기존 흐름으로 돌아간다(뒷자리 확인 없이 열기, 아파요·질문은 마지막 제출 메모에 함께 보냄). 적용하면 별도 배포 없이 켜진다.
- 남은 한계: 기존 `open_homework`·`submit_homework_feedback_v2` 는 여전히 토큰만으로 호출 가능하다(계약 유지). 뒷자리 확인은 앱 화면·새 함수 경로를 막는 단계다.
- 원장 화면 반영: 운동 중 통증(6점 이상)은 최종 제출 전에도 스케줄·오늘 타임라인 뱃지를 '통증 주의'로 바꾸고, 회원 상세 요약에 '운동 중 바로 온 기록', 수업 준비·숙제 상세에 '운동 중 통증'·'회원 질문'으로 보인다.
- 검증: `node --test`(전체, 새 PGlite DB 테스트 11개 포함), `tsc --noEmit`, `eslint`, `next build` 통과. `/h/demo-token` 로컬 서버에서 390px 전체 흐름(인사→소리→요약→운동→아파요·질문→좀 있다→기록→완료) 브라우저 확인. **실기기(카카오톡 인앱·iOS 무음 스위치) 검증과 운영 DB 적용은 별도**.

## 2026-11-20: 숙제 동작 20개 확장 + 회원 음성 코치 연결

- **구현됨·로컬 검증됨**: 숙제 1건당 동작 상한 3 → 20. `MAX_HOMEWORK_ITEMS`(lib/homework-schemas.ts) 한 곳에서 관리하고, 출제 바텀시트(QuickAssignDrawer)·초안 스토어·서버 오류 문구가 모두 이 상수를 쓴다.
- **SQL 추가·운영 미적용**: `supabase/migrations/20261120120000_homework_items_twenty.sql` — `homework_items.order_index` CHECK(1~20), `create_homework`·`create_homework_v2`의 개수·순서 검증을 1~20으로 재정의. 이 마이그레이션을 운영 Supabase에 적용해야 실제 4개 이상 출제가 저장된다. 미적용 상태에서는 RPC가 `invalid_items`를 돌려주고 화면에 "운동은 1~20개…" 안내가 뜬다.
- **구현됨·로컬 검증됨**: 회원 운동 화면(`/h/[token]`)에 음성 코치 진입 버튼을 연결했다. 버튼 탭(사용자 제스처)에서 AudioContext를 열고 `public/audio/counts/*.wav`(하나~스물, 서른·마흔·쉰)를 한 번에 디코딩해 `AudioBufferSourceNode.start(ctx.currentTime)` 으로 카운트를 재생한다(오프라인·미지원 시에만 speechSynthesis 폴백).
- **구현됨·로컬 검증됨**: 코칭 멘트는 원장님이 고른 코칭 태그(cue에 `, `로 이어 저장됨)를 우선 쓰고, 없으면 운동 DB 기본 코칭 태그를 쓴다. 세트 시작과 3회마다·절반 지점에 화면 중앙 배지 + 음성 큐로 나가며, 카운트 클립이 끝난 뒤에 말한다.
- 음성 코치에서 마친 세트는 기존 세트 로그 큐로 그대로 기록되고, 종료 시 마친 동작·세트 수가 최종 피드백 판정에 반영된다.
- 검증: `node --test`(전체), `tsc --noEmit`, `eslint`, `next build` 통과. `/h/demo-token` 로컬 서버에서 버튼 렌더와 카운트 파일 HTTP 200 확인. **실기기(카카오톡 인앱 브라우저·iOS) 오디오 검증은 별도**다.

## 4단계 완료 (2026-09-13)

- 현재 단일 상태: **4 DONE → 다음 5 NOT_STARTED**. 5단계 코드·인증 전환은 시작하지 않았다.
- Ubuntu WSL 공식 Docker Engine client/server 29.8.0·Compose5.5.1·daemon을 확인했다. 기존 Docker 자원·시스템 패키지·DB는 제거하지 않았다.
- PostgreSQL17 전용 dev/test/restore 컨테이너와 volume을 만들고 각각 `127.0.0.1:55432/55433/55434`에만 바인딩했다. WSL 호출 종료 뒤 컨테이너가 멈추므로 runbook대로 명시 시작한다.
- Drizzle migration `0000_fine_taskmaster`·`0001_integrity-contracts`: clean apply PASS, 0000 대표 seed→0001 upgrade PASS, 적용 전후 데이터 지문 `e770d1…d6e7`과 행 수 동일.
- 실제 PostgreSQL 전체 스키마 무결성 PASS 11/11. 교차 강사 부모 참조, 입력 CHECK, 숙제+항목 원자 롤백, 1~3개 연속 순서, 토큰 해시/회수/재발급, 제출 정정 lineage, 멱등키, 최소 권한, 필수 인덱스를 검사했다.
- custom backup 71,542 bytes, SHA-256 `5246dcaa8399936e58d3b37d9ae989235c5445aa22907e2d613d7dde02938fed`; 별도 restore DB에 복원 후 지문 `match:true`, migration 2, 무결성 11/11.
- 최종 `npm run verify` PASS(오류 0; DB env 미지정 전용 테스트 12개는 명시적 skip), `npm run build` PASS. 실제 DB PASS는 별도의 명시 env 실행 증거이며 기본 skip과 구분한다.
- 상세 명령·실패/보정·증거: [P0 검사표](P0_VERIFICATION_MATRIX.md), [로컬 PostgreSQL runbook](../infra/postgres/README.md). 기존 앱 데이터·`.env.local`·Supabase URL/key/Auth/RLS/RPC/migration은 접속·변경·삭제하지 않았다. 외부 업로드·배포 없음.

## 3단계 완료 기록 (2026-09-13)

- 당시 **3 DONE → 4 BLOCKED**, 5 NOT_STARTED였다. 현재 단일 상태 원본은 [EXECUTION_CONTROL](EXECUTION_CONTROL.md).
- [P0 검사표](P0_VERIFICATION_MATRIX.md): 신규 41개 중 PASS3/FAILED8/BLOCKED30. 테스트 위치·실행 명령·원인별 실패·미구현 adapter 계약은 검사표와 [contracts/README](../contracts/README.md)에 있다.
- `npm run verify`: 기존48+새2 PASS50, 미구현30 SKIP/BLOCKED, 타입·린트 성공. `npm run build` 성공, `npm run test:p0:bundle` PASS1. `test:p0:legacy`는 의도한 불변조건 미충족 8개로 exit1. 엄격 `P0_REQUIRE_RUNTIME=1`은 adapter 부재 시 exit1로 fail closed. Node20 기존 런타임이며 Node24/실PG/실세션 검증은 아니다.
- 우선 P0: 소유권/권한(교차 강사 회원 연결·자기 Pro 승격), 숙제 생성 원자성, 제출 멱등성. 입력 CHECK 누락·장애를 빈 목록으로 반환하는 문제도 기록했다. 기존 앱/SQL을 이 단계에서 고쳐 실패를 지우지 않았다.
- 최신 사용자 요청에 맞춰 3~5단계 명칭을 정정하고 ADR에 명칭 매핑과 후속 수행/정정 구분을 반영했다. 새 key+performed_at은 독립 관찰이며 정정과 다르다. 기술 라이브러리 선택은 유지했다.
- `homework-data-integrity` 미설치 재확인. 데이터 기준 문서와 Supabase/Postgres Skill로 검사했으며 개인 Skill 실행으로 주장하지 않는다.
- **4단계 차단:** 사용자는 공식 apt 저장소의 Docker Engine/Compose 설치를 승인했다. Ubuntu WSL 24.04.3·systemd 확인, Docker/Compose/psql 없음. `sudo -n true`가 `sudo: a password is required`로 실패해 추가 권한 시 중단 조건에 따라 설치를 멈췄다. root 우회·비밀번호 요청·패키지 제거·apt 저장소 추가·DB 생성 모두 하지 않았다. 사용자 직접 sudo 설치 또는 추가 권한의 명시적 허가 후 4단계 재개. 채팅에 비밀번호를 받지 않는다.
- 이번 변경: `contracts/` 실행 계약/실패 재현/비밀 검사, `tests/p0-*.test.mjs`, package.json의 테스트 script 3개, 관련 기준/실행/핸드오프 문서. 기존 테스트·앱·인증·Supabase SQL·package-lock·실제 환경변수 유지. 커밋·외부 DB·업로드·배포 없음.
- 새 복구 기준선: `C:/Users/tmd31/.codex/visualizations/2026/09/12/01a093c4-d507-7a61-affa-0e3b0264e203/instructor-sync-pre-stage3-2026-09-13/`, ZIP82개 해시 검사. SHA256·복구 방법은 P0 검사표. 이전 1단계 기준선도 보존.
- 최종 감사: 착수 전82개 중 허가된 문서5개+package.json만 변경, 나머지76개 해시 동일. 새 파일8개, 사라진 파일0, 기존 삭제 상태 동일, HEAD/index 유지. 상대 링크42개 오류0·diff/공백 검사 통과. 감사 재실행 스크립트는 위 복구 폴더의 `audit.cjs`다.

## 2단계 — 자체 PostgreSQL 기술 결정 (과거 완료 기록, 2026-09-13)

- 당시 판정 **READY**, 단계 **DONE**, 당시 다음 **3 / NOT_STARTED**. 현재 원본: [EXECUTION_CONTROL.md](EXECUTION_CONTROL.md). READY는 합성 로컬 구현 준비이며 실제 이전·운영 승인이 아니다.
- [ADR-001](POSTGRES_ARCHITECTURE_DECISION.md)에 로컬 Supabase 의존성 7개 테이블·RLS·5개 RPC·Auth/트리거·환경/테스트/배포 조사와 목표 모델을 기록했다. 실제 외부 프로젝트 상태·실데이터 유무는 확인하지 않았다.
- 확정: Docker Compose PostgreSQL17·목표 Node24, Better Auth 이메일/비밀번호·DB 세션, Drizzle+pg·단일 SQL migration 이력, Route Handler→서비스→저장소, 해시 토큰·복합 FK·트랜잭션/멱등 정정, 단일 쓰기 전환·백업/시점별 롤백. 상세 정책은 복제하지 않고 ADR을 따른다.
- `homework-practical-review` 적용 완료. `homework-data-integrity`는 9월 13일 개인 설치 폴더를 재확인했으나 없고 대화 목록에도 없다. 새로 만들지 않았으며 데이터 규범 문서와 Supabase/Postgres Skill을 대체 기준으로 검토했다. 해당 개인 Skill 사용 완료로 주장하지 않는다.
- 9월 12일 현재 코드의 `npm run verify`: 48/48·타입·린트 통과, `npm run build` 통과. 닫힌 loopback DB 주소와 기존 PGlite 합성 테스트만 사용. Node20에서의 기존 회귀 결과이며 목표 Node24/새 auth·DB 검증은 3단계 이후다. middleware 폐기 예정 경고 잔존.
- 이번 변경은 요청된 결정/데이터/실행/핸드오프 문서와 충돌 해소용 AGENTS·문서 인덱스·제품 기준의 최소 문구 수정이다. 앱·SQL·인증·패키지·환경변수 파일 변경 없음. 인덱스·HEAD·기존 삭제/미추적 코드 보존, 커밋·외부 업로드·DB 접속·배포 없음.
- 최종 문서 검사: 활성 문서 9개·상대 링크 29개 오류 0, AGENTS 62줄, `git diff --check` 통과. 1단계 manifest 기준 비문서 66개 해시 일치, 기준선 파일 삭제 없음. 기술 미확정/다음 단계 1이라는 오래된 현재형 문구를 정리했다.
- 사용자에게 필요한 기술 질문은 0개. 실제 제공자 구매·실제 데이터 존재 확인·보관/동의·복구 목표의 운영 승인은 파일럿/실제 전환 전에 필요하다. 기존 데모 새 링크 실패·수업404는 미해결이며 6~8단계 종단간 흐름 회귀 항목으로 유지한다.

## 1단계 — 로컬 데모와 기준선 결과 (과거 완료 기록, 2026-09-12)

- 당시 상태: **DONE**, 검증 수준: **로컬 검증됨**, 당시 다음 단계는 2였다. 현재 상태 원본: [EXECUTION_CONTROL.md](EXECUTION_CONTROL.md).
- 결과표·재실행 명령·복구 방법: [STAGE_1_LOCAL_DEMO_BASELINE.md](STAGE_1_LOCAL_DEMO_BASELINE.md).
- 데모 진입, 합성 회원 등록·수정, 1개/3개 동작 작성, 고정 샘플의 완료/못함·통증·메모 UI, 코치 제어, 첫 재등록 카드 확인. 실제 저장 성공으로 간주하지 않는다.
- 실패: 생성한 새 링크는 회원 화면에서 유효하지 않음. 일반 작성 완료 후 다음 수업 버튼은 `/app/session`으로 가서 404. Pro 제한 구간과 실제 음성 출력·실기기·실DB는 검증하지 않았다.
- `npm run verify`: 48/48 테스트·TypeScript·ESLint 통과. `npm run build`: 통과. 최초 빌드는 샌드박스 EPERM으로 실패했으나 동일 명령의 허용된 로컬 재실행으로 통과. middleware 폐기 예정 경고 잔존.
- 코드·DB·인증·의존성 수정 없음. 기존 비문서 파일 66개가 0단계 시작 시 해시와 동일함을 확인했다. 이번 수정은 실행 상태·핸드오프·문서 인덱스와 신규 검사 보고서뿐이다.
- 브랜치 `main`, HEAD `d30925bd437e504d64a514e533a5986e46f54829`, 스테이징 변경 없음. 기존 강의 앱 삭제와 운동숙제 신규 파일의 전체 전환 범위를 승인된 커밋 단위로 확정하지 못해 커밋하지 않았다.
- 새 로컬 기준선: `C:/Users/tmd31/.codex/visualizations/2026/09/12/01a093c4-d507-7a61-affa-0e3b0264e203/instructor-sync-stage1-baseline-2026-09-12/`. ZIP·Git patch·상태/해시 manifest·복구 설명을 함께 보존한다. 아래 pre-guidelines 스냅샷은 이전 이력이며 최신 기준선이 아니다.
- 검사용 서버·임시 탭 종료. 외부 DB·업로드·배포·실제 회원 데이터 사용 없음. 2단계 아키텍처·파일럿 결정은 착수하지 않았다.

## 0단계 — 작업환경 설정 결과 (과거 완료 기록, 2026-09-12)

- 당시 상태: **DONE**, 검증 수준: **로컬 검증됨**, 당시 다음 단계는 1이었다. 현재 단계·다음 단계는 [EXECUTION_CONTROL.md](EXECUTION_CONTROL.md)를 따른다.
- 사용 Skill: `skill-creator`. `AGENTS.md`는 이미 짧고 실행 가능하여 수정하지 않았다. 문서 인덱스에 실행 상태·설정용 지침·Skill 라우팅만 추가했다.
- [CHATGPT_PROJECT_INSTRUCTIONS.md](CHATGPT_PROJECT_INSTRUCTIONS.md)는 붙여넣기용 14줄이다. 현재 도구에 프로젝트 지침 직접 저장 기능이 없어 UI 설정은 미적용이다.
- 사용자 UI 작업 1개: ChatGPT 운동숙제 프로젝트 우측 상단 `⋯ → 프로젝트 설정 → 프로젝트 지침`에 위 파일 전문을 붙여넣고 저장한다. 로컬 설치 Skill과 저장소 파일은 일반 ChatGPT 대화에서 자동 접근 가능하다고 가정하지 않는다.

### 개인 Skill 설치 확인

| 이름 | 실제 확인 | 설명/범위 |
| --- | --- | --- |
| `homework-data-integrity` | 미설치: 검색한 경로에 해당 이름/설명을 가진 SKILL.md 없음 | 설치본 설명 확인 불가. 기대 역할은 데이터·인증 무결성 검토 |
| `homework-release-gate` | 미설치: 검색한 경로에 해당 이름/설명을 가진 SKILL.md 없음 | 설치본 설명 확인 불가. 기대 역할은 출시 준비 판정 |
| `homework-practical-review` | 신규 개인 설치·로컬 검증 완료 | 운동숙제 새 기능·제품 정책·센터 파일럿 범위·사용자 흐름·운영 방식의 구현 전 검토. 일반 코딩·단순 UI 수정·구현 후 코드 리뷰 제외 |

설치 확인은 대화 Skill 목록 대신 파일시스템을 우선했다. `C:/Users/tmd31/.codex/skills/`와 `.codex/plugins/cache/`의 SKILL.md 이름·설명을 검색했고, 사용자 `.agents/skills/`, `.claude/skills/` 및 저장소 `.agents/skills/`, `.claude/skills/`, `.codex/skills/` 경로도 확인했으나 존재하지 않았다. 확인하지 못한 다른 컴퓨터·클라우드의 설치 상태는 주장하지 않는다. 기존 두 Skill은 새로 만들지 않았다.

새 설치본: `C:/Users/tmd31/.codex/skills/homework-practical-review/SKILL.md`.
SHA-256: `EE533D37F7843E6068DDCA0CB39B9043A4E03A8F8D0393FED8B5D206F2115AC5`.
작업용 staging은 저장소 밖 visualization 폴더에 두었고, 개인 탐색 경로에는 설치본 하나만 있다. 현재 대화 목록의 갱신이나 자동 선택 성공까지 검증한 것은 아니다.

### 0단계 검사와 다음 작업 경계

- `quick_validate.py` 실행은 PyYAML 부재로 실패했다. 의존성 변경 없이 이 Skill의 단순 YAML 필드, 이름 규칙·길이, 설명·placeholder, 설치본 해시 일치, 문서 참조를 별도 Node 검사로 확인해 통과했다. 공식 검증기 통과로 표기하지 않는다.
- 적용 범위 수동 검토: 새 파일럿 운영 정책·사용자 흐름 검토는 적용, 버튼 색상 변경·단순 오류 수정·다른 프로젝트 요청은 제외. 자동 라우터 실험 결과는 아니다.
- 문서 링크·14줄 길이·0~10 단계 상태와 다음 단계 참조를 검사했다. `npm run verify` 48/48 테스트·TypeScript·ESLint 통과, `npm run build` 통과. 기존 middleware 폐기 예정 경고가 남는다.
- DB 검사는 기존 메모리 PGlite 테스트만 실행했으며 실제 DB에 연결하지 않았다. 앱·DB·인증·의존성 코드는 변경하지 않았다.
- 후속 데이터/인증 작업과 출시 판정에는 미설치 Skill 문제를 명시하고 필요한 대체 기준을 정해야 한다. 0단계 완료는 DB 이전·운영 사용 허가가 아니다.

## 현재 기준

- 이 저장소의 현재 제품은 운동숙제 Next.js 애플리케이션이다.
- 소원 앱, 과거 강의 분석, FastAPI/LangChain 지침과 경로는 현재 범위가 아니다.
- 현재 Supabase Postgres/Auth/RLS/RPC를 유지한다. 자체 PostgreSQL 이전은 아직 시작하지 않았다.
- 운영 배포, 외부 업로드, 실제 데이터 접근·변경은 수행하지 않았다.

## 2026-09-12 완료

- 작업 전 상태를 외부 로컬 폴더에 전체 workspace ZIP과 Git binary patch로 보존하고 SHA-256을 기록했다.
- `AGENTS.md`를 제품 목표, 흐름, 진입점, 문서 라우팅, 보존 규칙, DB 불변조건, 검사·운영 경계만 남긴 실행 지침으로 교체했다.
- `PRODUCT_BASELINE.md`를 제품 결정의 단일 기준으로 만들고 확정·검증 중·제안·폐기와 구현·검증 상태를 분리했다.
- `DATA_INTEGRITY_AND_POSTGRES_MIGRATION.md`에 소유권·원자성·멱등성·토큰 최소 권한과 이전 착수 게이트를 정리했다.
- 과거 GTM/검토/일일 핸드오프를 참고 또는 보관 문서로 표시하고 `docs/README.md`에 요청별 최소 읽기 경로를 만들었다.
- 실제 DB 구조, SQL 마이그레이션, 인증 코드, 애플리케이션 코드는 변경하지 않았다.
- 문서 링크/상태 검사를 통과했고, `npm run verify`는 48/48 테스트·TypeScript·ESLint를 통과했으며 `npm run build`도 통과했다. 빌드에는 Next.js의 `middleware` 파일명 폐기 예정 경고가 남는다.

## 보존 스냅샷

경로: `C:\Users\tmd31\.codex\visualizations\2026\09\12\01a093c4-d507-7a61-affa-0e3b0264e203\instructor-sync-snapshot-2026-09-12-pre-guidelines`

- 기준 커밋: `d30925bd437e504d64a514e533a5986e46f54829`
- `workspace-current-safe.zip`: 현재 존재 파일 전체(비밀값·의존성·빌드 캐시 제외)
- `working-tree.patch`: 기준 커밋 대비 추적 변경과 삭제
- 복구 절차와 해시는 스냅샷 폴더의 `README.md` 참조

## 현재 데이터 위험과 미확정 사항

- 숙제와 동작 생성은 연속 insert라 중간 실패 시 부모 숙제가 남을 수 있다.
- 회원 제출은 원자적 RPC 코드와 로컬 롤백 테스트가 있으나 요청 ID가 없어 재시도 멱등성이 없다.
- 실제 Supabase 적용 상태와 두 실제 강사 계정 간 격리는 확인하지 않았다.
- 자체 PostgreSQL의 기술 선택·토큰·전환/롤백은 ADR-001에서 확정했다. 실제 제공자·운영 정책·적용/복구 검증은 남아 있다.
- 무료 10개 센터의 기간·회원 한도·지원 범위·유료 전환과 가격은 미확정이다.

## 다음 작업 전 체크리스트

다음 작업은 [EXECUTION_CONTROL.md](EXECUTION_CONTROL.md)의 **4단계 재개**다. Docker 설치 권한을 먼저 해결하고 AGENTS, 문서 인덱스, 실행 상태, ADR, P0 검사표에서 필요한 계약을 읽는다. 4단계 clean/upgrade·무결성·복원이 실제 통과하기 전 5단계를 시작하지 않는다. 과거 문맥이나 데이터 문서의 개념 번호를 실행 단계로 해석하지 않는다.

현재 판정: **기술 결정 READY / 4단계 환경 설치 BLOCKED / 실제 마이그레이션·운영 전환 미준비**. 사용자 요청 4~5단계는 미완료로 남아 있다.
