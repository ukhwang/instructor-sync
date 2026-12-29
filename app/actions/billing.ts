"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCardBilling, getMySubscription, getServiceDb } from "@/lib/billing/server";
import { refundPayment } from "@/lib/billing/service";
import { billingMessage, decidePaymentInputSchema, manualPaymentInputSchema, refundInputSchema } from "@/lib/billing/types";
import { createClient } from "@/lib/supabase/server";

export type BillingActionResult = { ok: true; amount?: number } | { ok: false; message: string };
const envelope = z.object({ success: z.boolean(), reason: z.string().optional(), amount_krw: z.number().optional() });

async function callAsTrainer(fn: string, args: Record<string, unknown>): Promise<BillingActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(fn, args);
    const parsed = envelope.safeParse(data);
    if (error || !parsed.success) return { ok: false, message: billingMessage("unavailable") };
    if (!parsed.data.success) return { ok: false, message: billingMessage(parsed.data.reason ?? "") };
    revalidatePath("/app", "layout");
    return { ok: true, amount: parsed.data.amount_krw };
  } catch {
    return { ok: false, message: billingMessage("unavailable") };
  }
}

export async function requestManualPaymentAction(input: z.infer<typeof manualPaymentInputSchema>): Promise<BillingActionResult> {
  const parsed = manualPaymentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: billingMessage("invalid_months") };
  return callAsTrainer("request_manual_payment", { p_plan_id: parsed.data.planId, p_months: parsed.data.months });
}

export async function setCancelAction(cancel: boolean): Promise<BillingActionResult> {
  return callAsTrainer("set_my_subscription_cancel", { p_cancel: cancel === true });
}

export async function decidePaymentAction(input: z.infer<typeof decidePaymentInputSchema>): Promise<BillingActionResult> {
  const parsed = decidePaymentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: billingMessage("payment_not_found") };
  return callAsTrainer("admin_decide_manual_payment", { p_payment_id: parsed.data.paymentId, p_approve: parsed.data.approve, p_memo: null });
}

export async function refundPaymentAction(input: z.infer<typeof refundInputSchema>): Promise<BillingActionResult> {
  const parsed = refundInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: billingMessage("payment_not_found") };
  // 화면이 아니라 서버에서 다시 운영자인지 확인한다.
  const me = await getMySubscription();
  if (!me?.is_admin) return { ok: false, message: billingMessage("forbidden") };
  const db = getServiceDb();
  if (!db) return { ok: false, message: billingMessage("not_configured") };
  const outcome = await refundPayment(db, getCardBilling()?.toss ?? null, parsed.data.orderId);
  if (!outcome.ok) return { ok: false, message: billingMessage(outcome.reason) };
  revalidatePath("/app", "layout");
  return { ok: true };
}
