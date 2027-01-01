"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { isPublicDemoToken, submitHomeworkFeedbackV2Server } from "@/lib/db-server";
import { deriveDiscomfortAlertReasons, pickTopDiscomfortEntry } from "@/lib/discomfort/body-maps";
import { composeFeedbackNote, toDiscomfortLevel } from "@/lib/feedback-note";
import {
  ackRiskAlertRpc,
  completeLessonWithPlanRpc,
  getLessonLoopContext,
  getMemberLoopSummary,
  loopReasonMessage,
  reviewWorkoutsRpc,
  saveLessonPrecheck,
  searchExercises,
  submitWorkoutRpc,
  upsertMemberConditionRpc,
  type LessonLoopContext,
} from "@/lib/loop-server";
import {
  ackRiskAlertInputSchema,
  completeLessonInputSchema,
  lessonContextInputSchema,
  reviewWorkoutsInputSchema,
  saveConditionInputSchema,
  savePrecheckInputSchema,
  submitSurveyInputSchema,
  type AckRiskAlertInput,
  type CompleteLessonInput,
  type LessonContextInput,
  type ReviewWorkoutsInput,
  type SaveConditionInput,
  type SavePrecheckInput,
  type SubmitSurveyInput,
} from "@/lib/loop-schemas";
import { HOMEWORK_PASS_COOKIE } from "@/lib/member-link-schemas";
import type { LoopExerciseOption } from "@/lib/loop-types";

/* ────────────────────────────────────────────────────────────
 * 운동 루프(3단계) Server Actions.
 * - 값으로 실패를 돌려준다 (운영 빌드에서 throw 메시지는 가려진다).
 * - 데모 토큰은 DB를 쓰지 않는다: 화면이 브라우저에만 저장한다.
 * - 새 RPC가 없는 DB(마이그레이션 미적용)에서는 reason:'unsupported'.
 * ──────────────────────────────────────────────────────────── */

const PLAN_TTL_MS = 1000 * 60 * 60 * 24 * 7;

function kstToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 휴대폰 뒷자리 확인증(httpOnly 쿠키, 이 링크 경로에만 붙는다) */
async function readMemberPass(): Promise<string | null> {
  return (await cookies()).get(HOMEWORK_PASS_COOKIE)?.value ?? null;
}

/* ── ① 사전 체크 ───────────────────────────────────────────── */

export type SavePrecheckResult =
  | { ok: true; demo: boolean; replayed: boolean }
  | { ok: false; reason: string; message: string };

export async function savePrecheckAction(input: SavePrecheckInput): Promise<SavePrecheckResult> {
  const parsed = savePrecheckInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: "상태를 다시 선택해주세요." };
  const data = parsed.data;

  if (isPublicDemoToken(data.token)) {
    return { ok: true, demo: true, replayed: false };
  }

  const result = await saveLessonPrecheck({
    token: data.token,
    pass: await readMemberPass(),
    condition: data.condition,
    pain: data.pain,
    requestId: data.requestId,
  });
  if (!result.ok) return { ok: false, reason: result.reason, message: result.message };

  revalidatePath(`/h/${data.token}`);
  revalidatePath("/app");
  revalidatePath("/app/schedules");
  return { ok: true, demo: false, replayed: result.data.replayed };
}

/* ── ④ 회원 완료 설문 ──────────────────────────────────────── */

export type SubmitSurveyResult =
  | { ok: true; demo: boolean; alreadySubmitted: boolean; alerts: string[]; savedToWorkouts: boolean }
  | { ok: false; message: string; retryable: boolean };

export async function submitSurveyAction(input: SubmitSurveyInput): Promise<SubmitSurveyResult> {
  const parsed = submitSurveyInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "기록을 다시 확인해주세요", retryable: false };
  const data = parsed.data;

  if (isPublicDemoToken(data.token)) {
    const demoAlerts = new Set<string>();
    if ((data.painScore ?? 0) >= 7) demoAlerts.add("pain_high");
    if (data.numbness) demoAlerts.add("numbness");
    if (data.discomfortReport) {
      for (const reason of deriveDiscomfortAlertReasons(data.discomfortReport.entries)) {
        demoAlerts.add(reason);
      }
    }
    return {
      ok: true,
      demo: true,
      alreadySubmitted: false,
      alerts: [...demoAlerts].sort(),
      savedToWorkouts: false,
    };
  }

  const note = composeFeedbackNote({
    mood: data.mood,
    painAreas: data.painBodyPartId ? data.painAreaLabels : [],
    painScore: data.painBodyPartId ? data.painScore : null,
    completedSets: data.completedSets,
    totalSets: data.totalSets,
    memo: data.memo,
  });

  const pass = await readMemberPass();

  // 1) 새 기록(운동 줄 + 동작별 통증 + 위험 알림). 동작 매핑이 다 있으면 시도한다.
  let savedToWorkouts = false;
  let alerts: string[] = [];
  const discomfortReport = data.discomfortReport ?? null;
  const topEntry = discomfortReport ? pickTopDiscomfortEntry(discomfortReport.entries) : null;
  const effectivePainBodyPartId = topEntry?.body_part_id ?? data.painBodyPartId;
  const effectivePainScore = topEntry?.pain_score ?? data.painScore;
  const effectiveNumbness = discomfortReport
    ? discomfortReport.entries.some((entry) => entry.symptom === "tingle")
    : data.numbness;

  const mappedItems = data.items.filter((item) => item.exerciseId !== null);
  if (mappedItems.length === data.items.length && mappedItems.length > 0) {
    // 화면 설문의 통증은 한 벌이라 첫 동작 기록에 붙인다 (복수 구역×증상은 discomfort_report 로 전체 보존).
    const painBodyPartId = effectivePainBodyPartId;
    const workout = await submitWorkoutRpc({
      token: data.token,
      pass,
      performedOn: kstToday(),
      items: mappedItems.map((item, index) => ({
        exerciseId: item.exerciseId as string,
        completed: item.completed,
        painBodyPartId: index === 0 ? painBodyPartId : null,
        painScore: index === 0 && painBodyPartId ? effectivePainScore : null,
        numbness: index === 0 ? effectiveNumbness : false,
      })),
      discomfortReport,
      feel: data.feel,
      note: data.memo,
      requestId: data.requestId,
    });
    if (workout.ok) {
      savedToWorkouts = true;
      alerts = workout.data.alerts.map((alert) => alert.reason);
    } else if (workout.reason !== "unsupported") {
      console.warn("[submitSurveyAction] submit_workout rejected", workout.reason);
    }
  }

  // 2) 기존 제출 경로(숙제 상태·로그·트레이너 화면)를 그대로 유지한다.
  //    이미 운동 줄이 있으면 트리거가 중복 기록을 만들지 않는다 (ON CONFLICT DO NOTHING).
  //    exercise_id IS NULL 숙제에서도 discomfort_report 와 risk_reasons 가 homework_logs.payload 에 보존된다.
  try {
    const outcome = await submitHomeworkFeedbackV2Server({
      token: data.token,
      pass,
      completedItemIds: data.items.filter((item) => item.completed).map((item) => item.itemId),
      discomfortLevel: toDiscomfortLevel(effectivePainBodyPartId ? effectivePainScore : null),
      note,
      discomfortReport,
      requestId: data.requestId,
    });

    if (outcome.ok) {
      if (!savedToWorkouts && outcome.alerts && outcome.alerts.length > 0) {
        alerts = outcome.alerts;
      } else if (!savedToWorkouts && discomfortReport) {
        alerts = deriveDiscomfortAlertReasons(discomfortReport.entries);
      }
      revalidatePath(`/h/${data.token}`);
      revalidatePath("/app");
      revalidatePath("/app/schedules");
      return { ok: true, demo: false, alreadySubmitted: false, alerts, savedToWorkouts };
    }
    if (outcome.reason === "already_submitted") {
      return { ok: true, demo: false, alreadySubmitted: true, alerts, savedToWorkouts };
    }
    if (savedToWorkouts) {
      // 운동 줄은 저장됐다 — 기존 경로 실패를 회원에게 다시 시키지 않는다.
      console.warn("[submitSurveyAction] legacy submit failed after workout save", outcome.reason);
      revalidatePath(`/h/${data.token}`);
      return { ok: true, demo: false, alreadySubmitted: false, alerts, savedToWorkouts };
    }
    if (["not_found", "revoked", "expired", "phone_check_required", "consent_required"].includes(outcome.reason)) {
      return { ok: false, message: loopReasonMessage(outcome.reason), retryable: false };
    }
    return { ok: false, message: "전송에 실패했어요. 버튼을 한 번 더 눌러주세요", retryable: true };
  } catch (error) {
    console.error("[submitSurveyAction] failed", error instanceof Error ? error.message : "unknown");
    if (savedToWorkouts) {
      return { ok: true, demo: false, alreadySubmitted: false, alerts, savedToWorkouts };
    }
    return { ok: false, message: "인터넷 연결을 확인하고 한 번 더 눌러주세요", retryable: true };
  }
}

/* ── ③ 수업 완료 + 숙제(플랜) ───────────────────────────────── */

export type CompleteLessonResult =
  | {
      ok: true;
      packageRemaining: number | null;
      plan: { token: string; message: string; urlPath: string } | null;
    }
  | { ok: false; reason: string; message: string };

export async function completeLessonWithPlanAction(input: CompleteLessonInput): Promise<CompleteLessonResult> {
  const parsed = completeLessonInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: "입력값을 확인해주세요." };
  const data = parsed.data;

  const hasPlan = data.planItems.length > 0 && Boolean(data.why);
  const token = hasPlan ? crypto.randomBytes(12).toString("hex") : null;
  const expiresAt = hasPlan ? new Date(Date.now() + PLAN_TTL_MS).toISOString() : null;

  const result = await completeLessonWithPlanRpc({
    lessonId: data.lessonId,
    requestId: data.requestId,
    classItems: data.classItems,
    plan: hasPlan ? { why: data.why as string, planItems: data.planItems } : null,
    token,
    tokenExpiresAt: expiresAt,
  });
  if (!result.ok) return { ok: false, reason: result.reason, message: result.message };

  revalidatePath("/app");
  revalidatePath("/app/schedules");
  return { ok: true, packageRemaining: result.data.packageRemaining, plan: result.data.plan };
}

/* ── ⑤ 원장 피드백 ─────────────────────────────────────────── */

export type ReviewWorkoutsResult =
  | { ok: true; reviewedCount: number; alreadyReviewed: number }
  | { ok: false; reason: string; message: string };

export async function reviewWorkoutsAction(input: ReviewWorkoutsInput): Promise<ReviewWorkoutsResult> {
  const parsed = reviewWorkoutsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: "확인할 기록을 다시 골라주세요." };
  const result = await reviewWorkoutsRpc({
    workoutIds: parsed.data.workoutIds,
    comment: parsed.data.comment,
    requestId: parsed.data.requestId,
  });
  if (!result.ok) return { ok: false, reason: result.reason, message: result.message };
  revalidatePath("/app");
  revalidatePath("/app/members");
  return { ok: true, ...result.data };
}

export async function ackRiskAlertAction(
  input: AckRiskAlertInput,
): Promise<{ ok: true } | { ok: false; reason: string; message: string }> {
  const parsed = ackRiskAlertInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: "알림을 다시 확인해주세요." };
  const result = await ackRiskAlertRpc({ alertId: parsed.data.alertId, note: parsed.data.note });
  if (!result.ok) return { ok: false, reason: result.reason, message: result.message };
  revalidatePath("/app");
  return { ok: true };
}

export async function saveConditionAction(
  input: SaveConditionInput,
): Promise<{ ok: true } | { ok: false; reason: string; message: string }> {
  const parsed = saveConditionInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: "부위와 정도를 다시 골라주세요." };
  const result = await upsertMemberConditionRpc(parsed.data);
  if (!result.ok) return { ok: false, reason: result.reason, message: result.message };
  revalidatePath(`/app/members/${parsed.data.memberId}`);
  return { ok: true };
}

/* ── 조회 ─────────────────────────────────────────────────── */

export async function getLessonLoopContextAction(input: LessonContextInput): Promise<{
  supported: boolean;
  context: LessonLoopContext;
}> {
  const parsed = lessonContextInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      supported: false,
      context: { memberId: "", memberName: "", startsAt: "", options: [], activeConditions: [] },
    };
  }
  return getLessonLoopContext(parsed.data.lessonId, {
    memberId: parsed.data.memberId,
    memberName: parsed.data.memberName,
    startsAt: parsed.data.startsAt,
  });
}

export async function searchExercisesAction(query: string): Promise<LoopExerciseOption[]> {
  if (typeof query !== "string") return [];
  return searchExercises(query.slice(0, 40));
}

export async function getMemberLoopSummaryAction(memberId: string) {
  if (typeof memberId !== "string" || memberId.length === 0) {
    return { supported: false, workouts: [], openAlertCount: 0 };
  }
  return getMemberLoopSummary(memberId);
}
