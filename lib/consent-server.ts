import "server-only";

import { CONSENT_REASON_MESSAGE, CONSENT_REQUIRED_MESSAGE } from "@/lib/consent-schemas";
import { getMemberConsentServer, isPublicDemoToken } from "@/lib/db-server";

export type HealthConsentCheck =
  | { ok: true }
  | { ok: false; reason: "consent_required" | "invalid_link" | "unavailable"; message: string; retryable: boolean };

/**
 * 회원이 토큰으로 건강정보(통증·느낌·메모)를 보내는 모든 Server Action 의 첫머리에서 부른다.
 * - 동의 기록이 없거나 철회됐으면 저장하지 않는다 (consent_required).
 * - 동의 여부를 확인하지 못하면 저장하지 않는다 (fail-closed, 다시 시도 가능).
 * - 공개 데모 토큰은 DB 를 쓰지 않으므로 통과시킨다.
 */
export async function requireHealthConsent(token: string): Promise<HealthConsentCheck> {
  if (isPublicDemoToken(token)) return { ok: true };

  const consent = await getMemberConsentServer(token);
  if (consent.ok) {
    return consent.agreed
      ? { ok: true }
      : { ok: false, reason: "consent_required", message: CONSENT_REQUIRED_MESSAGE, retryable: false };
  }

  const known = CONSENT_REASON_MESSAGE[consent.reason];
  if (known) return { ok: false, reason: "invalid_link", ...known };
  return {
    ok: false,
    reason: "unavailable",
    message: "전송에 실패했어요. 버튼을 한 번 더 눌러주세요",
    retryable: true,
  };
}
