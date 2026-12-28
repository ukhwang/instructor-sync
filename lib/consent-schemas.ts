import { z } from "zod";

/** 동의 Server Action 입출력. "use server" 파일 밖에 둔다 (Client/Server 경계). */

export const setConsentInputSchema = z.object({
  token: z.string().min(1).max(200),
  agreed: z.boolean(),
});
export type SetConsentInput = z.infer<typeof setConsentInputSchema>;

export const setConsentResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), agreed: z.boolean() }),
  z.object({ ok: z.literal(false), message: z.string(), retryable: z.boolean() }),
]);
export type SetConsentResult = z.infer<typeof setConsentResultSchema>;

/** DB RPC (get_member_consent / set_member_consent) 응답 */
export const consentRpcSchema = z.union([
  z.object({ success: z.literal(true), agreed: z.boolean() }),
  z.object({ success: z.literal(false), reason: z.string() }),
]);
export type ConsentRpcResult = z.infer<typeof consentRpcSchema>;

export const CONSENT_REASON_MESSAGE: Record<string, { message: string; retryable: boolean }> = {
  not_found: { message: "숙제 링크를 찾을 수 없어요. 원장님께 새 링크를 받아주세요.", retryable: false },
  revoked: { message: "원장님이 이 숙제를 취소했어요.", retryable: false },
  expired: { message: "숙제 기간이 지났어요. 원장님께 새 링크를 받아주세요.", retryable: false },
};

export const CONSENT_REQUIRED_MESSAGE =
  "건강정보 수집에 동의하셔야 기록을 보낼 수 있어요. 동의하고 다시 보내주세요.";
