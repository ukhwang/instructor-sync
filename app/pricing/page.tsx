import type { Metadata } from "next";
import Link from "next/link";
import { getPlans } from "@/lib/billing/server";
import { formatKrw } from "@/lib/billing/types";

export const metadata: Metadata = { title: "요금 안내 — 운동숙제" };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const plans = (await getPlans()).filter((plan) => plan.sellable);
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 py-10 text-ink">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-tertiary">운동숙제 홈</Link>
      <h1 className="mt-4 text-[28px] font-bold tracking-tight">4주 동안 무료로 써보세요</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">카드 등록 없이 시작하고, 체험이 끝나도 자동으로 결제되지 않아요.</p>
      <ul className="mt-8 space-y-3">
        {plans.map((plan) => (
          <li key={plan.id} className="flex items-center justify-between rounded-2xl bg-subtle p-5">
            <span>
              <span className="block text-[17px] font-bold">{plan.name}</span>
              <span className="text-sm text-ink-tertiary">회원 {plan.member_limit}명까지</span>
            </span>
            <span className="font-bold tabular-nums">{plan.price_krw ? `월 ${formatKrw(plan.price_krw)}` : "준비 중"}</span>
          </li>
        ))}
      </ul>
      {plans.length === 0 && <p className="text-[15px] text-ink-secondary">요금을 정하고 있어요.</p>}
      <Link href="/login" className="ds-btn-primary mt-8 flex min-h-14 w-full items-center justify-center text-base">무료로 시작하기</Link>
    </main>
  );
}
