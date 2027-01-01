-- 초안: 아직 어느 DB에도 적용하지 않음 (2026-12-21)
-- ERD v7.2: 몸_상태_경과 PK에서 평가일을 빼고 경과순번(위크 일련번호)으로 바꿈
-- 실제 Supabase 테이블·컬럼·제약 이름은 확인하지 않았음. 적용 전 실제 이름으로 바꿔야 함.

begin;

alter table "몸_상태_경과" add column "경과순번" integer;

-- 기존 행: 같은 회원 몸 상태 안에서 평가일 순서대로 1, 2, 3…
with numbered as (
  select ctid,
         row_number() over (
           partition by "회원번호", "부위번호", "순번"
           order by "평가일"
         ) as rn
  from "몸_상태_경과"
)
update "몸_상태_경과" t
set "경과순번" = n.rn
from numbered n
where t.ctid = n.ctid;

alter table "몸_상태_경과" alter column "경과순번" set not null;

-- 기존 PK 제약 이름은 실제 DB에서 확인 후 바꿀 것
alter table "몸_상태_경과" drop constraint "몸_상태_경과_pkey";
alter table "몸_상태_경과"
  add constraint "몸_상태_경과_pkey"
  primary key ("회원번호", "부위번호", "순번", "경과순번");

commit;

-- ===== v7.2 두 번째 변경: 회원 담당 트레이너 필수 + 트레이너 상태(재직|퇴사) =====
-- 초안: 적용하지 않음. 실제 이름 확인 필요.
begin;

alter table "트레이너" add column "상태" text not null default '재직'
  check ("상태" in ('재직', '퇴사'));

-- 지금 담당이 비어 있는 회원은 그 센터 원장에게 붙임
update "회원" m
set "담당트레이너번호" = t."트레이너번호"
from "트레이너" t
where m."담당트레이너번호" is null
  and t."센터번호" = m."센터번호"
  and t."역할" = '원장';

alter table "회원" alter column "담당트레이너번호" set not null;

-- 트레이너 행 삭제는 막고(기록 보존), 담당 회원이 남은 트레이너는 퇴사 못 하게 함
create or replace function "퇴사_전_담당_확인"() returns trigger
language plpgsql as $$
begin
  if new."상태" = '퇴사' and old."상태" <> '퇴사' and exists (
    select 1 from "회원" where "담당트레이너번호" = new."트레이너번호"
  ) then
    raise exception '담당 회원을 다른 트레이너에게 넘긴 뒤에 퇴사 처리할 수 있습니다';
  end if;
  return new;
end $$;

create trigger "트레이너_퇴사_확인"
  before update of "상태" on "트레이너"
  for each row execute function "퇴사_전_담당_확인"();

commit;
