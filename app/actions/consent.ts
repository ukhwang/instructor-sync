"use server";

import { CONSENT_REASON_MESSAGE, setConsentInputSchema, type SetConsentInput, type SetConsentResult } from "@/lib/consent-schemas";
import { setMemberConsentServer } from "@/lib/db-server";

/**
 * 회원 건강정보 동의/철회. 실패는 throw 하지 않고 값으로 돌려준다
 * (운영 빌드에서는 throw 메시지가 가려지기 때문).
 */
export async function setConsentAction(input: SetConsentInput): Promise<SetConsentResult> {
  const parsed = setConsentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "요청을 확인해주세요", retryable: false };

  const outcome = await setMemberConsentServer(parsed.data.token, parsed.data.agreed);
  if (outcome.ok) return { ok: true, agreed: outcome.agreed };

  const known = CONSENT_REASON_MESSAGE[outcome.reason];
  if (known) return { ok: false, ...known };
  return { ok: false, message: "저장하지 못했어요. 인터넷을 확인하고 한 번 더 눌러주세요", retryable: true };
}
