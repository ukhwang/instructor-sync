"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatKrw, type Plan, type Subscription } from "@/lib/billing/types";
import { useBilling } from "./useBilling";

export function BillingPanel({
  subscription,
  plans,
  clientKey,
  transferAccount,
}: {
  subscription: Subscription;
  plans: Plan[];
  clientKey: string | null;
  transferAccount: string | null;
}) {
  const sellable = plans.filter((plan) => plan.sellable);
  const [planId, setPlanId] = useState<"standard" | "pro">(subscription.plan_id === "pro" ? "pro" : "standard");
  const billing = useBilling({ clientKey, customerKey: subscription.customer_key });
  const selected = sellable.find((plan) => plan.id === planId);
  const ready = Boolean(selected?.price_krw);
  const onCard = subscription.provider === "toss" && subscription.status !== "ended";

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="요금제" className="space-y-3">
        {sellable.map((plan) => (
          <button
            key={plan.id}
            type="button"
            role="radio"
            aria-checked={planId === plan.id}
            onClick={() => setPlanId(plan.id === "pro" ? "pro" : "standard")}
            className={cn("ds-press flex min-h-16 w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-left", planId === plan.id ? "border-ink" : "border-line")}
          >
            <span>
              <span className="block text-[17px] font-bold">{plan.name}</span>
              <span className="block text-sm text-ink-tertiary">회원 {plan.member_limit}명까지</span>
            </span>
            <span className="text-[15px] font-bold tabular-nums">{plan.price_krw ? `월 ${formatKrw(plan.price_krw)}` : "준비 중"}</span>
          </button>
        ))}
      </div>

      {billing.note && (
        <p role="status" className={cn("rounded-xl px-4 py-3 text-[15px] font-semibold", billing.note.error ? "bg-red-50 text-red-700" : "bg-subtle")}>
          {billing.note.text}
        </p>
      )}

      {!ready && <p className="text-[15px] text-ink-secondary">요금이 정해지면 여기에서 시작할 수 있어요. 지금은 체험으로 모두 쓸 수 있어요.</p>}
      {ready && clientKey && (
        <button type="button" disabled={billing.pending} onClick={() => billing.startCard(planId)} className="ds-btn-primary min-h-14 w-full text-base">
          {onCard ? "카드 바꾸기" : "카드로 시작하기"}
        </button>
      )}
      {ready && !onCard && (
        <div className="space-y-2">
          <button
            type="button"
            disabled={billing.pending}
            onClick={() => billing.requestTransfer(planId, 1)}
            className={cn(clientKey ? "ds-btn-secondary" : "ds-btn-primary", "min-h-14 w-full text-base")}
          >
            계좌이체로 1개월 신청하기
          </button>
          {transferAccount && <p className="text-center text-sm text-ink-secondary">입금 계좌 {transferAccount}</p>}
        </div>
      )}
      {onCard && (
        <button type="button" disabled={billing.pending} onClick={() => billing.setCancel(!subscription.cancel_at_period_end)} className="min-h-11 w-full text-sm font-semibold text-ink-tertiary underline underline-offset-4">
          {subscription.cancel_at_period_end ? "정기결제 다시 이어가기" : "정기결제 해지하기"}
        </button>
      )}
    </div>
  );
}
