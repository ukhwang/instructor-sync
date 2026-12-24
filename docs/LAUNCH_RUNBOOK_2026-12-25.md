# 출시 적용 순서 (2026-12-25)

> 상태: 코드 **구현됨 · 로컬 검증됨**. 아래 DB 세 건과 카드 결제는 **운영 미적용**이다.

## 1. 순서

앱을 먼저 배포하고 DB를 적용한다. 새 앱은 DB가 옛 상태여도 기존 흐름으로 동작한다(로컬에서 확인). 반대로 하면 옛 앱의 회원 제출이 막힌다.

| 순서 | 할 일 | 먼저 필요한 것 | 되돌리기 (`supabase/migrations/rollback/`) |
|---|---|---|---|
| 1 | 1일차 PR 병합·배포 | - | 병합 커밋 revert |
| 2 | `20261225000000_member_link_guard` 적용 | 1 | 같은 이름 `.down.sql` (우회 구멍이 다시 열림) |
| 3 | `20261225010000_member_consents` 적용 | 2, 운영자 이름·대표·이메일, 문구 확인 | `.down.sql` (받은 동의 기록은 남음) |
| 4 | 2일차 PR 병합·배포 | 1 | 병합 커밋 revert |
| 5 | `20261225020000_billing` 적용 | 3, 4 | `.down.sql` (확정된 결제가 있으면 멈춤) |
| 6 | 가격 입력, 운영자 계정 지정 | 5, 가격 결정 | 가격을 NULL로 되돌림 |
| 7 | 카드 시험 결제 | 토스 테스트 키 | 키 삭제 → 카드 버튼이 사라짐 |
| 8 | 실제 카드 결제 | 토스 심사 통과, 운영 키 | 테스트 키로 되돌림 |

DB를 적용한 뒤에는 파일명을 실제 이력 번호(`schema_migrations`)에 맞춘다.

5번을 적용하는 순간 기존 원장도 28일 체험이 시작된다. 실제 원장에게 알린 뒤 적용한다.

### 6번 SQL

```sql
UPDATE public.plans SET price_krw = <월 요금> WHERE id = 'standard';
UPDATE public.plans SET price_krw = <월 요금> WHERE id = 'pro';
INSERT INTO public.app_admins(user_id) SELECT id FROM auth.users WHERE email = '<운영자 이메일>';
```

## 2. 서울 이전 (DB 데이터가 적을 때)

Supabase는 프로젝트의 리전을 바꿀 수 없다. 서울(`ap-northeast-2`)에 새 프로젝트를 만들고 옮긴다.

1. 새 프로젝트를 만들고 저장소의 마이그레이션을 순서대로 적용한다.
2. 옛 DB에서 `auth.users`, `auth.identities`, `public` 데이터를 옮긴다. 트리거가 중복 행을 만들지 않게 멈춘 상태로 넣는다.
3. 테이블별 행 수와 원장 로그인을 비교한다.
4. Auth 설정(Site URL, Redirect URLs, 메일)을 옮긴다.
5. Vercel의 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 바꾸고 다시 배포한다.
6. 처리방침의 저장 위치 문구를 고친다.
7. 문제가 있으면 두 값을 옛 값으로 되돌린다. 옛 프로젝트는 2주 동안 지우지 않는다.

## 3. 사람이 설정할 것

- Supabase Auth → Redirect URLs에 `https://instructor-sync-three.vercel.app/auth/callback` 추가 (비밀번호 찾기)
- Supabase Auth → 메일 발송(SMTP). 기본 메일은 시험용이라 공개 가입 전에 바꾼다.
- Vercel 환경변수: `.env.example` 참고. 시크릿 키와 서비스 키에는 `NEXT_PUBLIC_`을 붙이지 않는다.
- Vercel과 Supabase 유료 전환: 첫 유료 고객 시점

## 4. 아직 확인하지 못한 것

- 실제 토스 테스트 키로 카드 등록, 결제, 환불 (모의 응답으로만 검사함)
- 실제 메일로 비밀번호 재설정
- 아이폰, 안드로이드, 카카오톡 안에서의 전체 흐름
- 약관, 처리방침, 동의 문구의 법률 검토
- `e2e/one-loop.spec.ts`는 옛 화면 기준이라 다시 써야 한다
