"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decidePaymentAction, refundPaymentAction, type BillingActionResult } from "@/app/actions/billing";
import { formatKrw, type AdminPayment } from "@/lib/billing/types";

const STATUS: Record<AdminPayment["status"], string> = { pending: "확인 전", paid: "결제 완료", failed: "실패", rejected: "취소", refunded: "환불" };

function useAdminPayments() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (question: string, work: () => Promise<BillingActionResult>) => {
    if (!window.confirm(question)) return;
    startTransition(async () => {
      const result = await work().catch((): BillingActionResult => ({ ok: false, message: "인터넷 연결을 확인해주세요." }));
      setMessage(result.ok ? "처리했어요." : result.message);
      router.refresh();
    });
  };
  return { message, pending, run };
}

export function AdminPayments({ payments }: { payments: AdminPayment[] }) {
  const { message, pending, run } = useAdminPayments();
  if (payments.length === 0) return <p className="text-[15px] text-ink-secondary">아직 결제 신청이 없어요.</p>;
  return (
    <div className="space-y-4">
      {message && <p role="status" className="rounded-xl bg-subtle px-4 py-3 text-[15px] font-semibold">{message}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {payments.map((payment) => {
          const who = payment.trainer_name || payment.trainer_email || "이름 없음";
          const amount = formatKrw(payment.amount_krw);
          return (
            <li key={payment.id} className="space-y-2 py-4">
              <p className="flex justify-between gap-3 text-[15px] font-bold">
                <span className="truncate">{who}</span>
                <span className="shrink-0 tabular-nums">{amount}</span>
              </p>
              <p className="text-sm text-ink-tertiary">
                {payment.plan_name} {payment.months}개월 · {payment.provider === "toss" ? "카드" : "계좌이체"} · {STATUS[payment.status]} · {payment.trainer_email}
              </p>
              {payment.status === "pending" && payment.provider === "manual" && (
                <div className="flex gap-2">
                  <button type="button" disabled={pending} className="ds-btn-primary min-h-11 flex-1 text-sm" onClick={() => run(`${who}님 ${amount} 입금을 확인했나요? 이용 기간이 바로 열려요.`, () => decidePaymentAction({ paymentId: payment.id, approve: true }))}>
                    입금 확인
                  </button>
                  <button type="button" disabled={pending} className="ds-btn-secondary min-h-11 flex-1 text-sm" onClick={() => run(`${who}님 신청을 취소할까요?`, () => decidePaymentAction({ paymentId: payment.id, approve: false }))}>
                    신청 취소
                  </button>
                </div>
              )}
              {payment.status === "paid" && (
                <button type="button" disabled={pending} className="min-h-11 text-sm font-semibold text-red-700 underline underline-offset-4" onClick={() => run(payment.provider === "toss" ? `${who}님 카드 결제 ${amount}을 전액 환불할까요? 되돌릴 수 없어요.` : `${who}님께 ${amount}을 이미 돌려보냈나요? 여기서는 기록만 바뀌어요.`, () => refundPaymentAction({ orderId: payment.order_id }))}>
                  전액 환불
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
