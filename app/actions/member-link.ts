"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  isPublicDemoToken,
  recordMemberConsentRpc,
  reportHomeworkDiscomfortRpc,
  reportHomeworkEventRpc,
  verifyMemberPhoneRpc,
} from "@/lib/db-server";
import { deriveDiscomfortAlertReasons } from "@/lib/discomfort/body-maps";
import { LEGAL_VERSION } from "@/lib/legal";
import {
  HOMEWORK_PASS_COOKIE,
  memberConsentInputSchema,
  type MemberConsentInput,
  reportHomeworkDiscomfortInputSchema,
  reportHomeworkEventInputSchema,
  verifyMemberPhoneInputSchema,
  type ReportHomeworkDiscomfortInput,
  type ReportHomeworkDiscomfortResult,
  type ReportHomeworkEventInput,
  type ReportHomeworkEventResult,
  type VerifyMemberPhoneInput,
  type VerifyMemberPhoneResult,
} from "@/lib/member-link-schemas";

/* ────────────────────────────────────────────────────────────
 * 회원 링크 v2 Server Actions (로그인 없음, 토큰 + 휴대폰 뒷자리 확인증)
 * - 원문 토큰·확인증·연락처는 로그에 남기지 않는다.
 * - 확인증은 httpOnly 쿠키로만 들고 다니고, 그 링크 경로(/h/<token>)에만 붙는다.
 * ──────────────────────────────────────────────────────────── */

const VERIFY_MESSAGE: Record<string, string> = {
  not_found: "숙제 링크를 찾을 수 없어요. 원장님께 새 링크를 받아주세요.",
  revoked: "원장님이 이 숙제를 마쳤어요. 새 링크를 받아주세요.",
  expired: "숙제 기간이 지났어요. 원장님께 새 링크를 받아주세요.",
  invalid_input: "숫자 4자리를 눌러주세요.",
};

function passCookiePath(token: string): string {
  return `/h/${token}`;
}

export async function verifyMemberPhoneAction(input: VerifyMemberPhoneInput): Promise<VerifyMemberPhoneResult> {
  const parsed = verifyMemberPhoneInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "숫자 4자리를 눌러주세요.", retryable: true };
  const { token, last4 } = parsed.data;

  // 체험 링크는 확인 없이 바로 통과한다.
  if (isPublicDemoToken(token)) return { ok: true };

  try {
    const outcome = await verifyMemberPhoneRpc(token, last4);
    if (outcome.ok) {
      const store = await cookies();
      const maxAge = Math.max(60, Math.floor((Date.parse(outcome.expiresAt) - Date.now()) / 1000));
      store.set({
        name: HOMEWORK_PASS_COOKIE,
        value: outcome.pass,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: passCookiePath(token),
        maxAge,
      });
      return { ok: true };
    }
    if (outcome.reason === "unsupported") return { ok: true };
    if (outcome.reason === "mismatch") {
      const left = outcome.remainingAttempts ?? 0;
      return {
        ok: false,
        message: `번호가 맞지 않아요. ${left}번 더 해볼 수 있어요.`,
        remainingAttempts: left,
        retryable: true,
      };
    }
    if (outcome.reason === "locked") {
      const minutes = Math.max(1, Math.ceil((outcome.retryAfterSeconds ?? 900) / 60));
      return {
        ok: false,
        message: `여러 번 틀려서 잠깐 잠겼어요. ${minutes}분 뒤에 다시 해주세요.`,
        retryAfterSeconds: outcome.retryAfterSeconds,
        retryable: false,
      };
    }
    const known = VERIFY_MESSAGE[outcome.reason];
    if (known) return { ok: false, message: known, retryable: outcome.reason === "invalid_input" };
    return { ok: false, message: "연결이 불안정해요. 다시 눌러주세요.", retryable: true };
  } catch {
    console.error("[verifyMemberPhoneAction] failed");
    return { ok: false, message: "연결이 불안정해요. 다시 눌러주세요.", retryable: true };
  }
}

const EVENT_MESSAGE: Record<string, { message: string; retryable: boolean }> = {
  not_found: { message: "숙제 링크를 찾을 수 없어요.", retryable: false },
  revoked: { message: "원장님이 이 숙제를 마쳤어요.", retryable: false },
  expired: { message: "숙제 기간이 지났어요.", retryable: false },
  phone_check_required: { message: "번호 확인이 다시 필요해요. 화면을 새로고침 해주세요.", retryable: false },
  consent_required: { message: "동의가 먼저 필요해요. 화면을 새로고침 해주세요.", retryable: false },
  too_many_events: { message: "오늘은 더 보낼 수 없어요. 마지막 기록에 함께 적어주세요.", retryable: false },
  request_payload_conflict: { message: "이미 다른 내용으로 보냈어요.", retryable: false },
};

export async function reportHomeworkEventAction(input: ReportHomeworkEventInput): Promise<ReportHomeworkEventResult> {
  const parsed = reportHomeworkEventInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "내용을 다시 확인해주세요", retryable: false, deferred: false };
  }
  const data = parsed.data;

  // 체험 링크는 저장하지 않는다 (공모전 시연용 샘플).
  if (isPublicDemoToken(data.token)) return { ok: true, saved: false };

  try {
    const store = await cookies();
    const pass = store.get(HOMEWORK_PASS_COOKIE)?.value ?? null;
    const outcome = await reportHomeworkEventRpc({
      token: data.token,
      pass,
      kind: data.kind,
      painAreas: data.painAreas,
      painScore: data.painScore,
      note: data.note?.trim() || null,
      requestId: data.requestId,
    });
    if (outcome.ok) {
      // 원장 화면(오늘 타임라인·회원 상세·수업 준비)이 다음 요청에서 바로 새 기록을 보게 한다.
      revalidatePath("/app", "layout");
      return { ok: true, saved: true };
    }
    if (outcome.reason === "unsupported") {
      return { ok: false, message: "마지막 기록과 함께 원장님께 보낼게요.", retryable: false, deferred: true };
    }
    const known = EVENT_MESSAGE[outcome.reason];
    if (known) return { ok: false, ...known, deferred: false };
    return { ok: false, message: "보내지 못했어요. 한 번 더 눌러주세요.", retryable: true, deferred: false };
  } catch {
    console.error("[reportHomeworkEventAction] failed");
    return { ok: false, message: "보내지 못했어요. 한 번 더 눌러주세요.", retryable: true, deferred: false };
  }
}

export async function reportHomeworkDiscomfortAction(
  input: ReportHomeworkDiscomfortInput,
): Promise<ReportHomeworkDiscomfortResult> {
  const parsed = reportHomeworkDiscomfortInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "불편한 부위를 다시 확인해주세요",
      retryable: false,
      deferred: false,
    };
  }
  const data = parsed.data;

  // 체험 링크는 DB에 쓰지 않는다.
  if (isPublicDemoToken(data.token)) {
    return {
      ok: true,
      saved: false,
      alerts: deriveDiscomfortAlertReasons(data.report.entries),
    };
  }

  try {
    const store = await cookies();
    const pass = store.get(HOMEWORK_PASS_COOKIE)?.value ?? null;
    const outcome = await reportHomeworkDiscomfortRpc({
      token: data.token,
      pass,
      report: data.report,
      note: data.note?.trim() || null,
      requestId: data.requestId,
    });
    if (outcome.ok) {
      revalidatePath("/app", "layout");
      return { ok: true, saved: true, alerts: outcome.alerts };
    }
    if (outcome.reason === "unsupported") {
      return {
        ok: false,
        message: "마지막 기록과 함께 원장님께 보낼게요.",
        retryable: false,
        deferred: true,
      };
    }
    const known = EVENT_MESSAGE[outcome.reason];
    if (known) return { ok: false, ...known, deferred: false };
    return { ok: false, message: "보내지 못했어요. 한 번 더 눌러주세요.", retryable: true, deferred: false };
  } catch {
    console.error("[reportHomeworkDiscomfortAction] failed");
    return { ok: false, message: "보내지 못했어요. 한 번 더 눌러주세요.", retryable: true, deferred: false };
  }
}

export async function recordMemberConsentAction(
  input: MemberConsentInput,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsed = memberConsentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "두 가지 모두 동의해야 시작할 수 있어요." };
  if (isPublicDemoToken(parsed.data.token)) return { ok: true };
  try {
    const pass = (await cookies()).get(HOMEWORK_PASS_COOKIE)?.value ?? null;
    const outcome = await recordMemberConsentRpc({ token: parsed.data.token, pass, version: LEGAL_VERSION });
    if (outcome.ok) return { ok: true };
    if (outcome.reason === "phone_check_required") {
      return { ok: false, message: "번호 확인이 다시 필요해요. 화면을 새로고침 해주세요." };
    }
    return { ok: false, message: "저장하지 못했어요. 한 번 더 눌러주세요." };
  } catch {
    console.error("[recordMemberConsentAction] failed");
    return { ok: false, message: "인터넷 연결을 확인하고 한 번 더 눌러주세요." };
  }
}
