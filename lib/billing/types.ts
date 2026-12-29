import { z } from "zod";

export const subscriptionSchema = z.object({
  plan_id: z.string(),
  plan_name: z.string(),
  member_limit: z.number().int(),
  member_count: z.number().int(),
  status: z.enum(["trialing", "active", "past_due", "ended"]),
  provider: z.enum(["manual", "toss"]).nullable(),
  current_period_end: z.string(),
  entitled: z.boolean(),
  cancel_at_period_end: z.boolean(),
  customer_key: z.uuid(),
  card_label: z.string().nullable(),
  is_admin: z.boolean(),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

export const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  member_limit: z.number().int(),
  price_krw: z.number().int().nullable(),
  sellable: z.boolean(),
});
export type Plan = z.infer<typeof planSchema>;

export const adminPaymentSchema = z.object({
  id: z.uuid(),
  order_id: z.string(),
  provider: z.enum(["manual", "toss"]),
  status: z.enum(["pending", "paid", "failed", "rejected", "refunded"]),
  amount_krw: z.number().int(),
  months: z.number().int(),
  created_at: z.string(),
  period_end: z.string().nullable(),
  plan_name: z.string(),
  trainer_name: z.string().nullable(),
  trainer_email: z.string().nullable(),
});
export type AdminPayment = z.infer<typeof adminPaymentSchema>;

export const manualPaymentInputSchema = z.object({
  planId: z.enum(["standard", "pro"]),
  months: z.number().int().min(1).max(12),
});
export const decidePaymentInputSchema = z.object({ paymentId: z.uuid(), approve: z.boolean() });
export const refundInputSchema = z.object({ orderId: z.string().regex(/^hw[mt]-[0-9a-f]{32}$/) });

const REASONS: Record<string, string> = {
  subscription_expired: "이용 기간이 끝났어요. 기록은 계속 볼 수 있고, 요금제를 시작하면 다시 등록할 수 있어요.",
  member_limit_reached: "지금 요금제의 회원 수를 모두 썼어요. 프로 요금제로 바꾸면 더 등록할 수 있어요.",
  plan_unavailable: "아직 준비 중인 요금제예요.",
  invalid_months: "이용 개월 수를 다시 골라주세요.",
  unauthorized: "로그인이 만료됐어요. 다시 로그인해주세요.",
  forbidden: "운영자만 볼 수 있어요.",
  already_decided: "이미 처리한 신청이에요.",
  already_active: "이미 카드로 이용 중이에요.",
  card_required: "카드를 먼저 등록해주세요.",
  no_card_subscription: "카드로 이용 중인 요금제가 없어요.",
  payment_not_found: "결제 기록을 찾을 수 없어요.",
  not_paid: "결제가 끝난 주문만 환불할 수 있어요.",
  not_configured: "카드 결제는 아직 준비 중이에요.",
  charge_failed: "카드 결제가 되지 않았어요. 카드 한도와 유효기간을 확인하거나 다른 카드를 등록해주세요.",
  charge_unknown: "결제 결과를 확인하고 있어요. 잠시 후 이 화면을 다시 열어주세요.",
  card_failed: "카드를 등록하지 못했어요. 다시 시도해주세요.",
};
export function billingMessage(reason: string): string {
  return REASONS[reason] ?? "처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}

/** DB 트리거가 던진 구독 오류를 찾는다. 아니면 null. */
export function subscriptionErrorReason(error: unknown): "subscription_expired" | "member_limit_reached" | null {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  if (message.includes("subscription_expired")) return "subscription_expired";
  if (message.includes("member_limit_reached")) return "member_limit_reached";
  return null;
}

export function formatKrw(amount: number): string {
  return `${amount.toLocaleString("ko-KR")}원`;
}

export function daysLeft(end: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(end) - now) / 86_400_000));
}
