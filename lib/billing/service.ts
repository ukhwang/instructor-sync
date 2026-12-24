import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { TossClient } from "./toss";

/** 카드 결제 흐름. DB(service_role)와 토스 클라이언트를 받아 순서만 책임진다. */
export type BillingOutcome = { ok: true } | { ok: false; reason: string };

const beginSchema = z.discriminatedUnion("success", [
  z.object({
    success: z.literal(true),
    order_id: z.string(),
    amount_krw: z.number().int(),
    resumed: z.boolean(),
    plan_name: z.string(),
    customer_key: z.string(),
    billing_key: z.string(),
  }),
  z.object({ success: z.literal(false), reason: z.string() }),
]);
const finishSchema = z.object({ success: z.boolean(), reason: z.string().optional(), status: z.string().optional() });

type Db = Pick<SupabaseClient, "rpc" | "from">;

export async function chargeSubscription(db: Db, toss: TossClient, trainerId: string, planId: string): Promise<BillingOutcome> {
  const begun = await db.rpc("billing_begin_charge", { p_trainer_id: trainerId, p_plan_id: planId });
  const order = beginSchema.safeParse(begun.data);
  if (begun.error || !order.success) return { ok: false, reason: "unavailable" };
  if (!order.data.success) return { ok: false, reason: order.data.reason };
  const { order_id, amount_krw, plan_name, customer_key, billing_key } = order.data;

  // 지난번에 결과를 몰랐던 주문이면 이미 결제됐는지 먼저 확인한다 (이중 결제 방지).
  const earlier = order.data.resumed ? await toss.findByOrderId(order_id) : null;
  if (earlier?.kind === "unknown" && earlier.code !== "NOT_FOUND_PAYMENT") return { ok: false, reason: "charge_unknown" };
  const charged = earlier?.kind === "ok" ? earlier : await toss.charge({
    billingKey: billing_key,
    customerKey: customer_key,
    amount: amount_krw,
    orderId: order_id,
    orderName: `운동숙제 ${plan_name} 1개월`,
  });
  // 결과를 모르면 주문을 '처리 중'으로 남긴다. 다음 시도에서 같은 주문번호로 다시 확인한다.
  if (charged.kind === "unknown") return { ok: false, reason: "charge_unknown" };
  const paid = charged.kind === "ok" && charged.data.status === "DONE" && charged.data.orderId === order_id;
  if (charged.kind === "ok" && !paid) return { ok: false, reason: "charge_unknown" };

  const finished = await db.rpc("billing_finish_charge", {
    p_order_id: order_id,
    p_paid: paid,
    p_payment_key: charged.kind === "ok" ? charged.data.paymentKey : null,
    p_amount: charged.kind === "ok" ? charged.data.totalAmount : null,
    p_failure_code: charged.kind === "rejected" ? charged.code : null,
  });
  const result = finishSchema.safeParse(finished.data);
  if (finished.error || !result.success || !result.data.success) return { ok: false, reason: "charge_unknown" };
  return result.data.status === "paid" ? { ok: true } : { ok: false, reason: "charge_failed" };
}

export async function registerCardAndSubscribe(
  db: Db,
  toss: TossClient,
  input: { trainerId: string; customerKey: string; authKey: string; planId: string },
): Promise<BillingOutcome> {
  const issued = await toss.issueBillingKey({ authKey: input.authKey, customerKey: input.customerKey });
  if (issued.kind !== "ok" || issued.data.customerKey !== input.customerKey) return { ok: false, reason: "card_failed" };
  const label = [issued.data.cardCompany, issued.data.cardNumber?.replace(/\D/g, "").slice(-4)].filter(Boolean).join(" ");
  const saved = await db.rpc("billing_save_key", {
    p_trainer_id: input.trainerId,
    p_billing_key: issued.data.billingKey,
    p_card_label: label,
  });
  if (saved.error) return { ok: false, reason: "card_failed" };
  const charged = await chargeSubscription(db, toss, input.trainerId, input.planId);
  // 이미 카드로 이용 중이면 카드만 바꾼 것이다.
  return !charged.ok && charged.reason === "already_active" ? { ok: true } : charged;
}

export async function renewDueSubscriptions(db: Db, toss: TossClient, limit = 50) {
  const summary = { due: 0, paid: 0, failed: 0, pending: 0 };
  const { data, error } = await db.rpc("billing_due", { p_limit: limit });
  if (error) throw new Error("billing_due_failed");
  const rows = z.array(z.object({ trainer_id: z.string(), plan_id: z.string() })).parse(data ?? []);
  summary.due = rows.length;
  for (const row of rows) {
    const outcome = await chargeSubscription(db, toss, row.trainer_id, row.plan_id);
    if (outcome.ok) summary.paid += 1;
    else if (outcome.reason === "charge_failed") summary.failed += 1;
    else summary.pending += 1;
  }
  return summary;
}

/** 전액 환불. 카드는 토스 취소가 성공한 뒤에만 기록한다. 계좌이체는 송금 뒤 기록만 한다. */
export async function refundPayment(db: Db, toss: TossClient | null, orderId: string): Promise<BillingOutcome> {
  const { data, error } = await db.from("payments").select("provider,payment_key,status").eq("order_id", orderId).maybeSingle();
  if (error || !data) return { ok: false, reason: "payment_not_found" };
  if (data.status !== "paid") return { ok: false, reason: "not_paid" };
  if (data.provider === "toss") {
    if (!toss || !data.payment_key) return { ok: false, reason: "not_configured" };
    const canceled = await toss.cancel({ paymentKey: String(data.payment_key), reason: "고객 요청 환불" });
    if (canceled.kind !== "ok" || canceled.data.status !== "CANCELED") return { ok: false, reason: "refund_failed" };
  }
  const marked = await db.rpc("billing_mark_refunded", { p_order_id: orderId });
  const result = finishSchema.safeParse(marked.data);
  return !marked.error && result.success && result.data.success ? { ok: true } : { ok: false, reason: "refund_failed" };
}
