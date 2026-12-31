import { z } from "zod";
import { discomfortReportSchema } from "@/lib/discomfort/body-maps";

/* ────────────────────────────────────────────────────────────
 * 회원 링크 v2 계약 (Server Action ↔ 클라이언트 ↔ RPC 응답)
 * - 휴대폰 뒷자리 확인: verify_homework_member_phone
 * - 확인을 거친 열기: open_homework_checked
 * - 운동 중 즉시 기록: report_homework_event
 * "use server" 파일이 아니므로 클라이언트에서도 안전하게 import 한다.
 * ──────────────────────────────────────────────────────────── */

/** 통증 부위 칩 (Figma 6-1). DB 는 1~10자 문자열 최대 8개만 받는다. */
export const MEMBER_BODY_AREAS = ["목", "어깨", "허리", "골반", "무릎", "손목", "발목", "기타"] as const;
export type MemberBodyArea = (typeof MEMBER_BODY_AREAS)[number];

/** 통증 정도 3단계 → 0~10 점수. 6 이상이면 원장 화면에 '통증 주의'가 뜬다. */
export const PAIN_INTENSITY = [
  { value: "mild", label: "조금 불편", score: 3 },
  { value: "pain", label: "아파요", score: 6 },
  { value: "severe", label: "많이 아파요", score: 9 },
] as const;
export type PainIntensity = (typeof PAIN_INTENSITY)[number]["value"];

export const HOMEWORK_PASS_COOKIE = "hw_member_pass";
export const MAX_EVENT_NOTE_LENGTH = 500;

const tokenSchema = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);

export const verifyMemberPhoneInputSchema = z.object({
  token: tokenSchema,
  last4: z.string().regex(/^[0-9]{4}$/, { message: "숫자 4자리를 눌러주세요" }),
});
export type VerifyMemberPhoneInput = z.infer<typeof verifyMemberPhoneInputSchema>;

export const verifyMemberPhoneRpcSchema = z.discriminatedUnion("success", [
  z.object({ success: z.literal(true), pass: z.string().regex(/^[0-9a-f]{64}$/), expires_at: z.string() }),
  z.object({
    success: z.literal(false),
    reason: z.string(),
    remaining_attempts: z.number().int().optional(),
    retry_after_seconds: z.number().int().optional(),
  }),
]);

export type VerifyMemberPhoneResult =
  | { ok: true }
  | { ok: false; message: string; remainingAttempts?: number; retryAfterSeconds?: number; retryable: boolean };

/** 개인정보와 건강정보 동의는 따로 받는다. 둘 다 true 일 때만 통과한다. */
export const memberConsentInputSchema = z.object({
  token: tokenSchema,
  privacy: z.literal(true),
  health: z.literal(true),
});
export type MemberConsentInput = z.infer<typeof memberConsentInputSchema>;

export const reportHomeworkEventInputSchema = z
  .object({
    token: tokenSchema,
    requestId: z.uuid(),
    kind: z.enum(["pain", "question"]),
    painAreas: z.array(z.string().min(1).max(10)).max(8),
    painScore: z.number().int().min(1).max(10).nullable(),
    note: z.string().max(MAX_EVENT_NOTE_LENGTH).nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "pain" && (value.painAreas.length === 0 || value.painScore === null)) {
      ctx.addIssue({ code: "custom", message: "불편한 곳과 정도를 골라주세요" });
    }
    if (value.kind === "question" && !value.note?.trim()) {
      ctx.addIssue({ code: "custom", message: "궁금한 점을 말하거나 적어주세요" });
    }
  });
export type ReportHomeworkEventInput = z.infer<typeof reportHomeworkEventInputSchema>;

export const reportHomeworkEventRpcSchema = z.discriminatedUnion("success", [
  z.object({ success: z.literal(true), log_id: z.string(), kind: z.string(), created_at: z.string() }),
  z.object({ success: z.literal(false), reason: z.string() }),
]);

export type ReportHomeworkEventResult =
  | { ok: true; saved: boolean }
  /** deferred: 즉시 저장 기능을 아직 쓸 수 없어 마지막 제출 메모에 함께 보내야 한다 */
  | { ok: false; message: string; retryable: boolean; deferred: boolean };

/** 운동 중 구조화 불편 부위 체크 / 즉시 중단 입력 */
export const reportHomeworkDiscomfortInputSchema = z.object({
  token: tokenSchema,
  requestId: z.uuid(),
  report: discomfortReportSchema,
  note: z.string().max(MAX_EVENT_NOTE_LENGTH).nullable(),
});
export type ReportHomeworkDiscomfortInput = z.infer<typeof reportHomeworkDiscomfortInputSchema>;

export const reportHomeworkDiscomfortRpcSchema = z.discriminatedUnion("success", [
  z.object({
    success: z.literal(true),
    log_id: z.string().optional(),
    workout_id: z.string().nullable().optional(),
    saved_to_workouts: z.boolean().optional(),
    alerts: z.array(z.object({ reason: z.string() })).optional(),
  }),
  z.object({ success: z.literal(false), reason: z.string() }),
]);

export type ReportHomeworkDiscomfortResult =
  | { ok: true; saved: boolean; alerts: string[] }
  | { ok: false; message: string; retryable: boolean; deferred: boolean };

/** open_homework_checked 의 progress (회원 본인 제출 일수 집계) */
export const memberProgressSchema = z.object({
  streak_days: z.number().int().min(0),
  last_day: z.string().nullable(),
  week_count: z.number().int().min(0),
  today: z.string(),
});
export type MemberLinkProgress = z.infer<typeof memberProgressSchema>;

/** 완료 직후 연속 일수: 오늘 이미 했으면 그대로, 어제까지 이어졌으면 +1, 아니면 1 */
export function streakAfterToday(progress: MemberLinkProgress | null): number | null {
  if (!progress) return null;
  if (progress.last_day === progress.today) return Math.max(1, progress.streak_days);
  const yesterday = new Date(`${progress.today}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = yesterday.toISOString().slice(0, 10);
  return progress.last_day === yesterdayKey ? progress.streak_days + 1 : 1;
}

/** 이번 주 횟수: 오늘 처음 제출이면 +1 */
export function weekCountAfterToday(progress: MemberLinkProgress | null): number | null {
  if (!progress) return null;
  return progress.last_day === progress.today ? progress.week_count : progress.week_count + 1;
}
