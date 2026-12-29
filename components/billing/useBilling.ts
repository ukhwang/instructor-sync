"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestManualPaymentAction, setCancelAction, type BillingActionResult } from "@/app/actions/billing";
import { formatKrw } from "@/lib/billing/types";

type PlanId = "standard" | "pro";
interface TossPayment {
  requestBillingAuth(input: { method: "CARD"; successUrl: string; failUrl: string }): Promise<void>;
}
declare global {
  interface Window {
    TossPayments?: (clientKey: string) => { payment(input: { customerKey: string }): TossPayment };
  }
}

const SDK_URL = "https://js.tosspayments.com/v2/standard";
let sdk: Promise<void> | null = null;
function loadSdk(): Promise<void> {
  if (window.TossPayments) return Promise.resolve();
  sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      sdk = null;
      reject(new Error("sdk"));
    };
    document.head.appendChild(script);
  });
  return sdk;
}

export function useBilling(options: { clientKey: string | null; customerKey: string }) {
  const router = useRouter();
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (work: () => Promise<BillingActionResult>, done: (result: { amount?: number }) => string) =>
    startTransition(async () => {
      setNote(null);
      try {
        const result = await work();
        setNote(result.ok ? { text: done(result), error: false } : { text: result.message, error: true });
        if (result.ok) router.refresh();
      } catch {
        setNote({ text: "인터넷 연결을 확인하고 다시 눌러주세요.", error: true });
      }
    });

  return {
    note,
    pending,
    requestTransfer: (planId: PlanId, months: number) =>
      run(
        () => requestManualPaymentAction({ planId, months }),
        ({ amount }) => `${amount ? `${formatKrw(amount)} ` : ""}계좌이체를 신청했어요. 입금이 확인되면 바로 열어드려요.`,
      ),
    setCancel: (cancel: boolean) =>
      run(() => setCancelAction(cancel), () => (cancel ? "해지했어요. 남은 기간까지 쓸 수 있어요." : "정기결제를 다시 이어가요.")),
    startCard: (planId: PlanId) =>
      startTransition(async () => {
        setNote(null);
        try {
          if (!options.clientKey) return;
          await loadSdk();
          await window.TossPayments?.(options.clientKey).payment({ customerKey: options.customerKey }).requestBillingAuth({
            method: "CARD",
            successUrl: `${window.location.origin}/app/billing/card?plan=${planId}`,
            failUrl: `${window.location.origin}/app/billing?result=card_failed`,
          });
        } catch {
          setNote({ text: "카드 등록창을 열지 못했어요. 다시 눌러주세요.", error: true });
        }
      }),
  };
}
