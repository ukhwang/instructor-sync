import type { Metadata } from "next";
import { BillingPanel } from "@/components/billing/BillingPanel";
import { getCardBilling, getMySubscription, getPlans } from "@/lib/billing/server";
import { billingMessage, daysLeft } from "@/lib/billing/types";

export const metadata: Metadata = { title: "요금제 — 운동숙제" };
export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const [{ result }, subscription, plans] = await Promise.all([searchParams, getMySubscription(), getPlans()]);
  if (!subscription) {
    return (
      <div className="mx-auto max-w-[560px]">
        <h1 className="text-[28px] font-bold tracking-tight">요금제</h1>
        <p className="mt-4 text-[15px] text-ink-secondary">요금제를 준비하고 있어요. 지금은 그대로 쓰시면 돼요.</p>
      </div>
    );
  }
  const card = getCardBilling();
  const left = daysLeft(subscription.current_period_end);
  const end = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(subscription.current_period_end));
  const reason = typeof result === "string" ? result : null;

  return (
    <div className="mx-auto max-w-[560px] space-y-7">
      <h1 className="text-[28px] font-bold tracking-tight">요금제</h1>
      {reason && (
        <p role="status" className="rounded-xl bg-subtle px-4 py-3 text-[15px] font-semibold">
          {reason === "paid" ? "결제가 끝났어요. 이용 기간이 늘었어요." : billingMessage(reason)}
        </p>
      )}
      <section className="rounded-[20px] bg-subtle p-5">
        <p className="text-[15px] font-semibold text-ink-secondary">{subscription.plan_name}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{subscription.entitled ? `${left}일 남았어요` : "이용 기간이 끝났어요"}</p>
        <p className="mt-2 text-sm text-ink-tertiary">
          {subscription.entitled
            ? `${end}까지${subscription.cancel_at_period_end ? " · 해지 예정" : ""}`
            : "기록은 계속 볼 수 있어요. 새 숙제와 새 회원 등록만 멈춰요."}
        </p>
        <p className="mt-1 text-sm text-ink-tertiary">
          회원 {subscription.member_count}/{subscription.member_limit}명{subscription.card_label ? ` · ${subscription.card_label}` : ""}
        </p>
      </section>
      {card?.isTest && <p className="text-sm font-semibold text-ink-tertiary">카드 결제 시험 중이에요. 실제 돈은 나가지 않아요.</p>}
      <BillingPanel subscription={subscription} plans={plans} clientKey={card?.clientKey ?? null} transferAccount={process.env.MANUAL_TRANSFER_ACCOUNT?.trim() || null} />
    </div>
  );
}
