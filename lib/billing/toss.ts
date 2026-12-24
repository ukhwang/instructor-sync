import { z } from "zod";

/**
 * 토스페이먼츠 자동결제 API. 시크릿 키를 쓰므로 서버에서만 부른다.
 * 결과는 세 가지다: 성공 / 카드사가 거절(확정 실패) / 알 수 없음(시간 초과·5xx).
 * '알 수 없음'은 실패로 기록하지 않는다. 같은 주문번호·멱등키로 다시 물으면 처음 결과가 돌아온다.
 */
const BASE_URL = "https://api.tosspayments.com";
const TIMEOUT_MS = 20_000;

export type TossResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "rejected"; code: string }
  | { kind: "unknown"; code: string };

const billingKeySchema = z.object({
  billingKey: z.string().min(1).max(200),
  customerKey: z.string(),
  cardCompany: z.string().nullish(),
  cardNumber: z.string().nullish(),
});
const paymentSchema = z.object({
  paymentKey: z.string().min(1),
  orderId: z.string(),
  status: z.string(),
  totalAmount: z.number().int(),
});
const errorSchema = z.object({ code: z.string() });

/** 카드 문제가 아니라 우리 설정·토스 상태 문제인 코드. 실패 횟수로 세지 않는다. */
const NOT_A_CARD_REJECTION = new Set([
  "INVALID_API_KEY",
  "UNAUTHORIZED_KEY",
  "INCORRECT_BASIC_AUTH_FORMAT",
  "FORBIDDEN_REQUEST",
  "NOT_FOUND_PAYMENT",
  "PROVIDER_ERROR",
  "FAILED_INTERNAL_SYSTEM_PROCESSING",
  "IDEMPOTENT_REQUEST_PROCESSING",
  "ALREADY_PROCESSED_PAYMENT",
  "DUPLICATED_ORDER_ID",
]);

async function request<T>(
  fetcher: typeof fetch,
  secretKey: string,
  path: string,
  body: Record<string, unknown> | null,
  idempotencyKey: string | null,
  schema: z.ZodType<T>,
): Promise<TossResult<T>> {
  try {
    const response = await fetcher(`${BASE_URL}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const parsed = schema.safeParse(json);
      return parsed.success ? { kind: "ok", data: parsed.data } : { kind: "unknown", code: "UNEXPECTED_RESPONSE" };
    }
    const error = errorSchema.safeParse(json);
    const code = error.success ? error.data.code : `HTTP_${response.status}`;
    const uncertain = response.status >= 500 || [401, 408, 409, 429].includes(response.status) || NOT_A_CARD_REJECTION.has(code);
    return { kind: uncertain ? "unknown" : "rejected", code };
  } catch {
    return { kind: "unknown", code: "NETWORK" };
  }
}

export function createTossClient(secretKey: string, fetcher: typeof fetch = fetch) {
  return {
    issueBillingKey: (input: { authKey: string; customerKey: string }) =>
      request(fetcher, secretKey, "/v1/billing/authorizations/issue", input, `issue-${input.authKey}`.slice(0, 300), billingKeySchema),
    charge: (input: { billingKey: string; customerKey: string; amount: number; orderId: string; orderName: string }) => {
      const { billingKey, ...body } = input;
      return request(fetcher, secretKey, `/v1/billing/${encodeURIComponent(billingKey)}`, body, input.orderId, paymentSchema);
    },
    /** 결과를 몰랐던 주문을 주문번호로 다시 찾는다. */
    findByOrderId: (orderId: string) =>
      request(fetcher, secretKey, `/v1/payments/orders/${encodeURIComponent(orderId)}`, null, null, paymentSchema),
    cancel: (input: { paymentKey: string; reason: string }) =>
      request(fetcher, secretKey, `/v1/payments/${encodeURIComponent(input.paymentKey)}/cancel`, { cancelReason: input.reason }, `cancel-${input.paymentKey}`, paymentSchema),
  };
}
export type TossClient = ReturnType<typeof createTossClient>;
