"use client";

import Link from "next/link";
import { PencilBuddy } from "./PencilBuddy";
import { useMemberConsent } from "./useMemberConsent";

function ConsentRow({
  title,
  detail,
  checked,
  onChange,
}: {
  title: string;
  detail: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl bg-[#F5F6F8] p-4">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[#2563EB]" />
      <span>
        <span className="block text-[16px] font-bold">{title}</span>
        <span className="mt-1 block text-[14px] leading-relaxed text-[#374151]">{detail}</span>
      </span>
    </label>
  );
}

export function ConsentScreen({ token, memberName }: { token: string; memberName: string }) {
  const consent = useMemberConsent(token);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-6 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),20px)] text-[#111111]">
      <PencilBuddy size={64} className="mt-6" />
      <h1 className="mt-5 text-[24px] font-bold leading-snug tracking-tight">{memberName}님, 시작 전에 확인해주세요</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-[#374151]">
        기록은 원장님이 다음 수업을 준비하는 데 써요. 회원 정보가 삭제될 때까지 보관해요.
      </p>
      <div className="mt-6 space-y-3">
        <ConsentRow
          title="개인정보 동의 (필수)"
          detail="이름, 휴대폰 번호, 숙제 기록"
          checked={consent.privacy}
          onChange={consent.setPrivacy}
        />
        <ConsentRow
          title="건강정보 동의 (필수)"
          detail="통증 부위와 정도, 저림, 몸 상태 메모"
          checked={consent.health}
          onChange={consent.setHealth}
        />
      </div>
      <Link href="/privacy" target="_blank" className="mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-[#4B5563] underline underline-offset-4">
        자세히 보기
      </Link>
      <div className="mt-auto space-y-3 pt-8">
        <p className="text-[13px] leading-relaxed text-[#4B5563]">
          동의하지 않아도 돼요. 그러면 링크로 기록할 수 없으니 원장님께 숙제를 직접 받아주세요.
        </p>
        {consent.error && (
          <p role="alert" className="text-[14px] font-semibold text-red-700">
            {consent.error}
          </p>
        )}
        <button
          type="button"
          onClick={consent.submit}
          disabled={!consent.ready || consent.pending}
          className="min-h-14 w-full rounded-2xl bg-[#2563EB] px-5 text-[17px] font-bold text-white transition-transform active:scale-[0.98] disabled:bg-[#ECEEF1] disabled:text-[#6B7280]"
        >
          {consent.pending ? "저장하는 중..." : "동의하고 시작하기"}
        </button>
      </div>
    </main>
  );
}
