import "server-only";

import { createClient } from "@/lib/supabase/server";
import { billingMessage, subscriptionErrorReason } from "./billing/types";
import { asDataAccessError } from "./data-access-error";
import { parseDiscomfortReport, type DiscomfortReport } from "./discomfort/body-maps";
import type {
  ClassItemInput,
  IdleMember,
  LoopExerciseOption,
  LoopFeel,
  LoopPlanItem,
  MemberLoop,
  PlanItemInput,
  PrecheckCondition,
  ReviewQueue,
  ReviewWorkout,
} from "./loop-types";

/* ────────────────────────────────────────────────────────────
 * 운동 루프(3단계) 데이터 접근.
 *  - 읽기: 로그인 강사 세션 + RLS, 회원 링크는 토큰 RPC 만.
 *  - 쓰기: 1단계에서 추가한 SECURITY DEFINER RPC 만.
 *  - 3단계 SQL(20261209030000)이 아직 없는 DB 에서는 unsupported 로 돌려주고
 *    화면이 기존 흐름을 유지한다 (운영 DB 미적용 상태).
 * ──────────────────────────────────────────────────────────── */

export type LoopResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: string; message: string };

/** PostgREST: 함수/칸을 찾을 수 없음 → 마이그레이션 미적용 */
function isMissing(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "42883" ||
    /could not find the function|does not exist|schema cache/i.test(error.message ?? "")
  );
}

function isMissingRpc(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function/i.test(error.message ?? "");
}

const LOOP_REASON_MESSAGE: Record<string, string> = {
  unsupported: "이 화면은 아직 서버에 연결되지 않았어요. (데이터 v2 마이그레이션 미적용)",
  unauthorized: "로그인이 만료되었어요. 다시 로그인해주세요.",
  not_found: "숙제 링크를 찾을 수 없어요.",
  revoked: "원장님이 이 숙제 링크를 껐어요.",
  expired: "숙제 기간이 지났어요.",
  consent_required: "동의가 먼저 필요해요. 화면을 새로고침 해주세요.",
  phone_check_required: "번호 확인이 다시 필요해요. 화면을 새로고침 해주세요.",
  no_upcoming_lesson: "예정된 수업이 없어요.",
  invalid_condition: "상태를 다시 선택해주세요.",
  invalid_body_part: "부위를 다시 선택해주세요.",
  pain_body_part_required: "아픈 부위를 골라주세요.",
  exercise_not_in_plan: "이번 숙제에 없는 동작이에요.",
  invalid_items: "기록 형식이 맞지 않아요.",
  invalid_class_items: "동작 기록 형식이 맞지 않아요.",
  invalid_plan: "숙제 내용을 다시 확인해주세요.",
  lesson_not_found: "수업을 찾을 수 없어요.",
  invalid_status: "이미 취소·노쇼 처리된 수업이에요.",
  plan_required: "숙제를 먼저 만들어 주세요.",
  request_payload_conflict: "같은 요청이 다른 내용으로 저장됐어요. 화면을 새로고침 해주세요.",
  invalid_request_id: "요청 정보가 올바르지 않아요.",
  member_not_found: "회원을 찾을 수 없어요.",
  condition_not_found: "몸 상태 기록을 찾을 수 없어요.",
  workout_not_found: "확인할 기록을 찾을 수 없어요.",
  invalid_workout_ids: "확인할 기록을 다시 골라주세요.",
  alert_not_found: "위험 알림을 찾을 수 없어요.",
  invalid_comment: "한마디는 300자까지 쓸 수 있어요.",
};

export function loopReasonMessage(reason: string): string {
  return LOOP_REASON_MESSAGE[reason] ?? "요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}

async function callRpc<T>(
  fn: string,
  args: Record<string, unknown>,
  pick: (payload: Record<string, unknown>) => T,
): Promise<LoopResult<T>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(fn, args);
    if (isMissingRpc(error)) return { ok: false, reason: "unsupported", message: loopReasonMessage("unsupported") };
    const blocked = subscriptionErrorReason(error);
    if (blocked) return { ok: false, reason: blocked, message: billingMessage(blocked) };
    if (error) {
      console.error(`[loop] ${fn} rpc error`, error.code ?? "", error.message);
      return { ok: false, reason: "network", message: "서버에 연결하지 못했어요. 잠시 후 다시 시도해주세요." };
    }
    const envelope = data as Record<string, unknown> | null;
    if (!envelope || typeof envelope.success !== "boolean") {
      return { ok: false, reason: "unexpected_response", message: "결과를 확인하지 못했어요. 화면을 새로고침 해주세요." };
    }
    if (!envelope.success) {
      const reason = typeof envelope.reason === "string" ? envelope.reason : "rejected";
      return { ok: false, reason, message: loopReasonMessage(reason) };
    }
    return { ok: true, data: pick(envelope) };
  } catch (error) {
    console.error(`[loop] ${fn} failed`, error instanceof Error ? error.message : "unknown");
    return { ok: false, reason: "network", message: "서버에 연결하지 못했어요. 잠시 후 다시 시도해주세요." };
  }
}

/**
 * 회원 링크 RPC: 휴대폰 확인증을 검사하는 새 함수를 먼저 부른다.
 * 20261225000000 적용 전 DB 에서만 옛 함수로 돌아간다(적용 후에는 옛 함수 권한이 없다).
 */
async function callMemberRpc<T>(
  checkedFn: string,
  legacyFn: string,
  pass: string | null,
  args: Record<string, unknown>,
  pick: (payload: Record<string, unknown>) => T,
): Promise<LoopResult<T>> {
  const checked = await callRpc(checkedFn, { ...args, p_pass: pass }, pick);
  if (checked.ok || checked.reason !== "unsupported") return checked;
  return callRpc(legacyFn, args, pick);
}

/* ── 회원 링크: 플랜·사전 체크·원장 한마디 ─────────────────── */

export async function getMemberLoop(token: string, pass: string | null): Promise<LoopResult<MemberLoop>> {
  return callMemberRpc("open_homework_loop_checked", "open_homework_loop", pass, { p_token: token }, (payload) => {
    const plan = (payload.plan ?? {}) as Record<string, unknown>;
    const items = Array.isArray(plan.items) ? plan.items : [];
    return {
      plan: {
        id: String(plan.id ?? ""),
        planState: (plan.planState as MemberLoop["plan"]["planState"]) ?? null,
        endsOn: (plan.endsOn as string | null) ?? null,
        items: items.map((raw) => {
          const item = raw as Record<string, unknown>;
          return {
            homeworkItemId: String(item.homeworkItemId ?? ""),
            exerciseId: (item.exerciseId as string | null) ?? null,
            name: String(item.name ?? "운동"),
            orderIndex: Number(item.orderIndex ?? 0),
            frequencyKind: (item.frequencyKind as LoopPlanItem["frequencyKind"]) ?? null,
            perWeek: item.perWeek == null ? null : Number(item.perWeek),
            stoppedOn: (item.stoppedOn as string | null) ?? null,
            measureUnit: (item.measureUnit as string | null) ?? null,
            isAssessment: Boolean(item.isAssessment),
          } satisfies LoopPlanItem;
        }),
      },
      nextLesson: payload.nextLesson
        ? (() => {
            const next = payload.nextLesson as Record<string, unknown>;
            const precheck = next.precheck as Record<string, unknown> | null;
            return {
              id: String(next.id ?? ""),
              startsAt: String(next.startsAt ?? ""),
              precheck: precheck
                ? {
                    condition: (precheck.condition as PrecheckCondition | null) ?? null,
                    pain: precheck.pain == null ? null : Number(precheck.pain),
                    at: String(precheck.at ?? ""),
                  }
                : null,
            };
          })()
        : null,
      trainerComment: payload.trainerComment
        ? {
            text: String((payload.trainerComment as Record<string, unknown>).text ?? ""),
            at: ((payload.trainerComment as Record<string, unknown>).at as string | null) ?? null,
            performedOn: ((payload.trainerComment as Record<string, unknown>).performedOn as string | null) ?? null,
          }
        : null,
      recent: Array.isArray(payload.recent)
        ? (payload.recent as Array<Record<string, unknown>>).map((row) => ({
            performedOn: String(row.performedOn ?? ""),
            feel: (row.feel as LoopFeel | null) ?? null,
            reviewed: Boolean(row.reviewed),
          }))
        : [],
    } satisfies MemberLoop;
  });
}

export async function saveLessonPrecheck(input: {
  token: string;
  pass: string | null;
  condition: PrecheckCondition;
  pain: number | null;
  requestId: string;
}): Promise<LoopResult<{ replayed: boolean; startsAt: string | null }>> {
  return callMemberRpc(
    "save_lesson_precheck_checked",
    "save_lesson_precheck",
    input.pass,
    { p_token: input.token, p_condition: input.condition, p_pain: input.pain, p_request_id: input.requestId },
    (payload) => ({
      replayed: Boolean(payload.replayed),
      startsAt: (payload.starts_at as string | null) ?? null,
    }),
  );
}

export async function submitWorkoutRpc(input: {
  token: string;
  pass: string | null;
  performedOn: string;
  items: Array<{
    exerciseId: string;
    completed: boolean;
    doneSets?: number | null;
    doneReps?: number | null;
    doneSeconds?: number | null;
    measuredValue?: number | null;
    painBodyPartId?: string | null;
    painScore?: number | null;
    numbness?: boolean;
  }>;
  discomfortReport?: DiscomfortReport | null;
  feel: LoopFeel | null;
  note: string | null;
  requestId: string;
}): Promise<LoopResult<{ alerts: Array<{ reason: string }> }>> {
  const baseArgs = {
    p_token: input.token,
    p_performed_on: input.performedOn,
    p_items: input.items.map((item) => ({
      exercise_id: item.exerciseId,
      completed: item.completed,
      done_sets: item.doneSets ?? null,
      done_reps: item.doneReps ?? null,
      done_seconds: item.doneSeconds ?? null,
      measured_value: item.measuredValue ?? null,
      pain_body_part_id: item.painBodyPartId ?? null,
      pain_score: item.painScore ?? null,
      numbness: item.numbness ?? false,
    })),
    p_feel: input.feel,
    p_note: input.note,
    p_request_id: input.requestId,
  };
  const pickAlerts = (payload: Record<string, unknown>) => ({
    alerts: Array.isArray(payload.alerts) ? (payload.alerts as Array<{ reason: string }>) : [],
  });

  if (input.discomfortReport) {
    const extended = await callRpc(
      "submit_workout_discomfort_checked",
      {
        ...baseArgs,
        p_pass: input.pass,
        p_discomfort_report: input.discomfortReport,
      },
      pickAlerts,
    );
    if (extended.ok || extended.reason !== "unsupported") return extended;
  }

  return callMemberRpc("submit_workout_checked", "submit_workout", input.pass, baseArgs, pickAlerts);
}

/* ── 원장: 수업 완료 + 숙제(플랜) ───────────────────────────── */

export async function completeLessonWithPlanRpc(input: {
  lessonId: string;
  classItems: ClassItemInput[];
  plan:
    | {
        why: string;
        planItems: PlanItemInput[];
      }
    | null;
  token: string | null;
  tokenExpiresAt: string | null;
  requestId: string;
}): Promise<
  LoopResult<{
    packageRemaining: number | null;
    plan: { id: string; token: string; message: string; urlPath: string } | null;
  }>
> {
  const plan = input.plan
    ? {
        why: input.plan.why,
        token: input.token,
        token_expires_at: input.tokenExpiresAt,
        items: input.plan.planItems.map((item) => ({
          order_index: item.orderIndex,
          name: item.name,
          cue: item.cue,
          target_sets: item.targetSets,
          target_reps: item.targetReps,
          exercise_id: item.exerciseId,
          frequency_kind: item.frequencyKind,
          per_week: item.perWeek,
          starts_on: item.startsOn,
        })),
      }
    : null;

  return callRpc(
    "complete_lesson_with_plan",
    {
      p_lesson_id: input.lessonId,
      p_class_items: input.classItems.map((item) => ({
        exercise_id: item.exerciseId,
        completed: item.completed,
        done_sets: item.doneSets ?? null,
        done_reps: item.doneReps ?? null,
        done_seconds: item.doneSeconds ?? null,
        measured_value: item.measuredValue ?? null,
      })),
      p_plan: plan,
      p_request_id: input.requestId,
    },
    (payload) => {
      const result = payload.plan as Record<string, unknown> | null;
      return {
        packageRemaining: payload.packageRemaining == null ? null : Number(payload.packageRemaining),
        plan: result
          ? {
              id: String(result.id ?? ""),
              token: String(result.token ?? ""),
              message: String(result.message ?? ""),
              urlPath: String(result.urlPath ?? ""),
            }
          : null,
      };
    },
  );
}

/* ── 원장: 확인할 기록 ─────────────────────────────────────── */

export async function reviewWorkoutsRpc(input: {
  workoutIds: string[];
  comment: string | null;
  requestId: string;
}): Promise<LoopResult<{ reviewedCount: number; alreadyReviewed: number }>> {
  return callRpc(
    "review_workouts",
    { p_workout_ids: input.workoutIds, p_comment: input.comment, p_request_id: input.requestId },
    (payload) => ({
      reviewedCount: Number(payload.reviewedCount ?? 0),
      alreadyReviewed: Number(payload.alreadyReviewed ?? 0),
    }),
  );
}

export async function ackRiskAlertRpc(input: {
  alertId: string;
  note: string | null;
}): Promise<LoopResult<{ replayed: boolean }>> {
  return callRpc("ack_risk_alert", { p_alert_id: input.alertId, p_note: input.note }, (payload) => ({
    replayed: Boolean(payload.replayed),
  }));
}

export async function upsertMemberConditionRpc(input: {
  memberId: string;
  bodyPartId: string;
  conditionKind: "pain" | "post_op" | "rom_limit" | "weakness";
  severity: "mild" | "moderate" | "severe";
  side: "L" | "R" | "B" | null;
  startedOn: string | null;
  requestId: string;
}): Promise<LoopResult<{ id: string }>> {
  return callRpc(
    "upsert_member_condition",
    {
      p_member_id: input.memberId,
      p_body_part_id: input.bodyPartId,
      p_condition_kind: input.conditionKind,
      p_severity: input.severity,
      p_side: input.side,
      p_started_on: input.startedOn,
      p_condition_id: null,
      p_request_id: input.requestId,
    },
    (payload) => {
      const condition = (payload.condition ?? {}) as Record<string, unknown>;
      return { id: String(condition.id ?? "") };
    },
  );
}

type WorkoutRow = {
  id: string;
  homework_id: string;
  performed_on: string;
  kind: "class" | "home";
  feel: LoopFeel | null;
  member_note: string | null;
  trainer_comment: string | null;
  reviewed_at: string | null;
  discomfort_entries?: unknown;
};

type ItemRow = {
  id: string;
  workout_id: string;
  exercise_id: string;
  completed: boolean;
  pain_score: number | null;
  numbness: boolean;
  pain_body_part_id: string | null;
  discomfort_entries?: unknown;
  exercise: { id: string; name: string } | { id: string; name: string }[] | null;
};

function isMissingColumn(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || /column .* does not exist/i.test(error.message ?? "");
}

export type ReviewQueueResult = { supported: boolean; queue: ReviewQueue };

/**
 * 확인할 기록: 미확인 운동 줄(최근 20개) + 위험 알림 + 2일 넘게 기록 없는 회원.
 * 새 테이블이 없는 DB(마이그레이션 미적용)에서는 supported:false 로 조용히 비운다.
 */
export async function getReviewQueue(): Promise<ReviewQueueResult> {
  const empty: ReviewQueueResult = { supported: false, queue: { workouts: [], idleMembers: [] } };
  try {
    const supabase = await createClient();
    const initialWorkoutResult = await supabase
      .from("workouts")
      .select("id,homework_id,performed_on,kind,feel,member_note,trainer_comment,reviewed_at,discomfort_entries")
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20);
    let workoutData: WorkoutRow[] = (initialWorkoutResult.data ?? []) as WorkoutRow[];
    let workoutError = initialWorkoutResult.error;
    if (isMissingColumn(workoutError)) {
      const fallbackWorkoutResult = await supabase
        .from("workouts")
        .select("id,homework_id,performed_on,kind,feel,member_note,trainer_comment,reviewed_at")
        .order("performed_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(20);
      workoutData = (fallbackWorkoutResult.data ?? []) as WorkoutRow[];
      workoutError = fallbackWorkoutResult.error;
    }
    if (isMissing(workoutError)) return empty;
    if (workoutError) throw asDataAccessError("loop.reviewQueue", workoutError);

    const workouts = workoutData;
    if (workouts.length === 0) {
      return { supported: true, queue: { workouts: [], idleMembers: await getIdleMembers(supabase, new Map()) } };
    }

    const workoutIds = workouts.map((row) => row.id);
    const homeworkIds = [...new Set(workouts.map((row) => row.homework_id))];

    const [homeworkResult, initialItemResult, planResult] = await Promise.all([
      supabase.from("homework").select("id,member_id,member:members(id,name)").in("id", homeworkIds),
      supabase
        .from("workout_items")
        .select("id,workout_id,exercise_id,completed,pain_score,numbness,pain_body_part_id,discomfort_entries,exercise:exercise_catalog(id,name)")
        .in("workout_id", workoutIds),
      supabase.from("homework").select("id,member_id,member:members(id,name)").eq("plan_state", "active"),
    ]);

    let itemResult: { data: ItemRow[] | null; error: typeof initialItemResult.error } = {
      data: (initialItemResult.data ?? null) as ItemRow[] | null,
      error: initialItemResult.error,
    };
    if (isMissingColumn(itemResult.error)) {
      const fallbackItemResult = await supabase
        .from("workout_items")
        .select("id,workout_id,exercise_id,completed,pain_score,numbness,pain_body_part_id,exercise:exercise_catalog(id,name)")
        .in("workout_id", workoutIds);
      itemResult = {
        data: (fallbackItemResult.data ?? null) as ItemRow[] | null,
        error: fallbackItemResult.error,
      };
    }

    if (isMissing(itemResult.error)) return empty;
    if (homeworkResult.error) throw asDataAccessError("loop.reviewQueue.homework", homeworkResult.error);
    if (itemResult.error) throw asDataAccessError("loop.reviewQueue.items", itemResult.error);

    const homeworkRows = (homeworkResult.data ?? []) as Array<{
      id: string;
      member_id: string;
      member: { id: string; name: string } | { id: string; name: string }[] | null;
    }>;
    const memberByHomework = new Map<string, { id: string; name: string }>();
    for (const row of homeworkRows) {
      const member = Array.isArray(row.member) ? row.member[0] : row.member;
      if (member) memberByHomework.set(row.id, { id: member.id, name: member.name });
    }

    const items = (itemResult.data ?? []) as ItemRow[];
    const itemIds = items.map((row) => row.id);
    const alertResult = itemIds.length
      ? await supabase.from("risk_alerts").select("id,workout_item_id,reason,acked_at").in("workout_item_id", itemIds)
      : { data: [], error: null };
    if (isMissing(alertResult.error)) return empty;
    if (alertResult.error) throw asDataAccessError("loop.reviewQueue.alerts", alertResult.error);

    const alerts = (alertResult.data ?? []) as Array<{
      id: string;
      workout_item_id: string;
      reason: string;
      acked_at: string | null;
    }>;
    const alertsByItem = new Map<string, ReviewWorkout["alerts"]>();
    for (const alert of alerts) {
      const list = alertsByItem.get(alert.workout_item_id) ?? [];
      list.push({ id: alert.id, reason: alert.reason, ackedAt: alert.acked_at });
      alertsByItem.set(alert.workout_item_id, list);
    }

    const itemsByWorkout = new Map<string, ReviewWorkout["items"]>();
    const alertListByWorkout = new Map<string, ReviewWorkout["alerts"]>();
    for (const row of items) {
      const exercise = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise;
      const list = itemsByWorkout.get(row.workout_id) ?? [];
      list.push({
        name: exercise?.name ?? "운동",
        completed: row.completed,
        painScore: row.pain_score,
        numbness: row.numbness,
        painBodyPartId: row.pain_body_part_id,
        discomfortReport: parseDiscomfortReport(row.discomfort_entries),
      });
      itemsByWorkout.set(row.workout_id, list);
      const alertsForWorkout = alertListByWorkout.get(row.workout_id) ?? [];
      alertsForWorkout.push(...(alertsByItem.get(row.id) ?? []));
      alertListByWorkout.set(row.workout_id, alertsForWorkout);
    }

    const queue: ReviewWorkout[] = workouts.map((row) => {
      const member = memberByHomework.get(row.homework_id);
      const workoutItems = itemsByWorkout.get(row.id) ?? [];
      const fallbackItemReport = workoutItems.find((entry) => entry.discomfortReport)?.discomfortReport ?? null;
      return {
        workoutId: row.id,
        memberId: member?.id ?? "",
        memberName: member?.name ?? "회원",
        performedOn: row.performed_on,
        kind: row.kind,
        feel: row.feel,
        memberNote: row.member_note,
        trainerComment: row.trainer_comment,
        reviewed: row.reviewed_at !== null,
        items: workoutItems,
        alerts: alertListByWorkout.get(row.id) ?? [],
        discomfortReport: parseDiscomfortReport(row.discomfort_entries) ?? fallbackItemReport,
      };
    });

    const activePlans = isMissing(planResult.error)
      ? []
      : ((planResult.data ?? []) as Array<{
          id: string;
          member_id: string;
          member: { id: string; name: string } | { id: string; name: string }[] | null;
        }>);
    const planMemberByHomework = new Map<string, { id: string; name: string }>();
    for (const row of activePlans) {
      const member = Array.isArray(row.member) ? row.member[0] : row.member;
      if (member) planMemberByHomework.set(row.id, { id: member.id, name: member.name });
    }

    return {
      supported: true,
      queue: { workouts: queue, idleMembers: await getIdleMembers(supabase, planMemberByHomework) },
    };
  } catch (error) {
    console.error("[loop] reviewQueue failed", error instanceof Error ? error.message : "unknown");
    return empty;
  }
}

/** 활성 플랜이 있는데 2일 넘게 집 운동 기록이 없는 회원 */
async function getIdleMembers(
  supabase: Awaited<ReturnType<typeof createClient>>,
  planMemberByHomework: Map<string, { id: string; name: string }>,
): Promise<IdleMember[]> {
  if (planMemberByHomework.size === 0) return [];
  try {
    const homeworkIds = [...planMemberByHomework.keys()];
    const { data, error } = await supabase
      .from("workouts")
      .select("homework_id,performed_on")
      .in("homework_id", homeworkIds)
      .eq("kind", "home")
      .order("performed_on", { ascending: false });
    if (error) return [];

    const latest = new Map<string, string>();
    for (const row of (data ?? []) as Array<{ homework_id: string; performed_on: string }>) {
      if (!latest.has(row.homework_id)) latest.set(row.homework_id, row.performed_on);
    }
    const today = kstToday();
    const idle: IdleMember[] = [];
    for (const [homeworkId, member] of planMemberByHomework) {
      const last = latest.get(homeworkId) ?? null;
      const days = last ? daysBetween(last, today) : null;
      if (days === null || days >= 2) {
        idle.push({ memberId: member.id, memberName: member.name, lastPerformedOn: last, days });
      }
    }
    return idle.slice(0, 6);
  } catch {
    return [];
  }
}

function kstToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

/* ── 원장: 수업 완료 시트 후보 동작 ─────────────────────────── */

export interface LessonLoopContext {
  memberId: string;
  memberName: string;
  startsAt: string;
  options: LoopExerciseOption[];
  activeConditions: Array<{
    id: string;
    bodyPartId: string;
    side: string | null;
    kind: string;
    severity: string;
    startedOn: string | null;
  }>;
}

export async function getLessonLoopContext(
  lessonId: string,
  fallback: { memberId: string; memberName: string; startsAt: string },
): Promise<{ supported: boolean; context: LessonLoopContext }> {
  const base: LessonLoopContext = {
    memberId: fallback.memberId,
    memberName: fallback.memberName,
    startsAt: fallback.startsAt,
    options: [],
    activeConditions: [],
  };

  try {
    const supabase = await createClient();
    const { data: homeworkData, error: homeworkError } = await supabase
      .from("homework")
      .select("id,created_at")
      .eq("member_id", fallback.memberId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (homeworkError) throw asDataAccessError("loop.lessonContext.homework", homeworkError);

    const homeworkIds = ((homeworkData ?? []) as Array<{ id: string }>).map((row) => row.id);

    const [itemResult, conditionResult] = await Promise.all([
      homeworkIds.length
        ? supabase
            .from("homework_items")
            .select("exercise_id,name,order_index,homework_id,exercise:exercise_catalog(id,name,measure_unit,is_assessment)")
            .in("homework_id", homeworkIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("member_conditions")
        .select("id,body_part_id,side,condition_kind,severity,started_on")
        .eq("member_id", fallback.memberId)
        .is("resolved_on", null),
    ]);

    const supported = !isMissing(itemResult.error) && !isMissing(conditionResult.error);

    const optionMap = new Map<string, LoopExerciseOption>();
    if (!itemResult.error && itemResult.data) {
      for (const row of itemResult.data as Array<{
        exercise_id: string | null;
        name: string;
        homework_id: string;
        exercise:
          | { id: string; name: string; measure_unit: string | null; is_assessment: boolean }
          | Array<{ id: string; name: string; measure_unit: string | null; is_assessment: boolean }>
          | null;
      }>) {
        if (!row.exercise_id) continue;
        const exercise = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise;
        if (!exercise) continue;
        const existing = optionMap.get(row.exercise_id);
        // 최근 숙제(앞쪽)에 있는 동작을 우선한다.
        if (existing?.lastDone) continue;
        optionMap.set(row.exercise_id, {
          exerciseId: row.exercise_id,
          name: exercise.name ?? row.name,
          measureUnit: exercise.measure_unit ?? null,
          isAssessment: Boolean(exercise.is_assessment),
          lastDone: true,
          lastPainScore: null,
        });
      }
    }

    if (!conditionResult.error && conditionResult.data) {
      base.activeConditions = (conditionResult.data as Array<{
        id: string;
        body_part_id: string;
        side: string | null;
        condition_kind: string;
        severity: string;
        started_on: string | null;
      }>).map((row) => ({
        id: row.id,
        bodyPartId: row.body_part_id,
        side: row.side,
        kind: row.condition_kind,
        severity: row.severity,
        startedOn: row.started_on,
      }));
    }

    // 4주 평가 동작은 후보에 항상 올린다.
    const { data: assessmentData } = await supabase
      .from("exercise_catalog")
      .select("id,name,measure_unit,is_assessment")
      .eq("status", "published")
      .eq("is_assessment", true)
      .limit(12);
    for (const row of (assessmentData ?? []) as Array<{
      id: string;
      name: string;
      measure_unit: string | null;
      is_assessment: boolean;
    }>) {
      if (optionMap.has(row.id)) continue;
      optionMap.set(row.id, {
        exerciseId: row.id,
        name: row.name,
        measureUnit: row.measure_unit,
        isAssessment: true,
        lastDone: false,
        lastPainScore: null,
      });
    }

    // 지난 수업 통증 점수는 참고로만 붙인다.
    const options = [...optionMap.values()];
    return { supported, context: { ...base, options } };
  } catch (error) {
    console.error("[loop] lessonContext failed", error instanceof Error ? error.message : "unknown");
    return { supported: false, context: base };
  }
}

/* ── 원장: 회원의 최근 루프 기록 (수업 준비) ─────────────────── */

export interface MemberLoopSummary {
  supported: boolean;
  workouts: Array<{
    performedOn: string;
    kind: "class" | "home";
    feel: LoopFeel | null;
    reviewed: boolean;
    trainerComment: string | null;
    discomfortReport?: DiscomfortReport | null;
    items: Array<{ name: string; completed: boolean; painScore: number | null; numbness: boolean }>;
  }>;
  openAlertCount: number;
}

export async function getMemberLoopSummary(memberId: string): Promise<MemberLoopSummary> {
  const empty: MemberLoopSummary = { supported: false, workouts: [], openAlertCount: 0 };
  try {
    const supabase = await createClient();
    const { data: homeworkData, error: homeworkError } = await supabase
      .from("homework")
      .select("id")
      .eq("member_id", memberId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (homeworkError) return empty;

    const homeworkIds = ((homeworkData ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (homeworkIds.length === 0) return { supported: true, workouts: [], openAlertCount: 0 };

    type WorkoutSummaryRow = {
      id: string;
      performed_on: string;
      kind: "class" | "home";
      feel: LoopFeel | null;
      reviewed_at: string | null;
      trainer_comment: string | null;
      discomfort_entries?: unknown;
    };
    const initialWorkoutResult = await supabase
      .from("workouts")
      .select("id,performed_on,kind,feel,reviewed_at,trainer_comment,discomfort_entries")
      .in("homework_id", homeworkIds)
      .order("performed_on", { ascending: false })
      .limit(5);
    let workouts: WorkoutSummaryRow[] = (initialWorkoutResult.data ?? []) as WorkoutSummaryRow[];
    let workoutError = initialWorkoutResult.error;
    if (isMissingColumn(workoutError)) {
      const fallbackWorkoutResult = await supabase
        .from("workouts")
        .select("id,performed_on,kind,feel,reviewed_at,trainer_comment")
        .in("homework_id", homeworkIds)
        .order("performed_on", { ascending: false })
        .limit(5);
      workouts = (fallbackWorkoutResult.data ?? []) as WorkoutSummaryRow[];
      workoutError = fallbackWorkoutResult.error;
    }
    if (workoutError) return empty;
    if (workouts.length === 0) return { supported: true, workouts: [], openAlertCount: 0 };

    const { data: itemData } = await supabase
      .from("workout_items")
      .select("id,workout_id,completed,pain_score,numbness,exercise:exercise_catalog(name)")
      .in("workout_id", workouts.map((row) => row.id));

    const items = (itemData ?? []) as Array<{
      id: string;
      workout_id: string;
      completed: boolean;
      pain_score: number | null;
      numbness: boolean;
      exercise: { name: string } | Array<{ name: string }> | null;
    }>;
    const { data: alertData } = items.length
      ? await supabase
          .from("risk_alerts")
          .select("id,workout_item_id,acked_at")
          .in("workout_item_id", items.map((row) => row.id))
      : { data: [] as Array<{ id: string; workout_item_id: string; acked_at: string | null }> };

    const alerts = (alertData ?? []) as Array<{ id: string; workout_item_id: string; acked_at: string | null }>;

    return {
      supported: true,
      workouts: workouts.map((row) => ({
        performedOn: row.performed_on,
        kind: row.kind,
        feel: row.feel,
        reviewed: row.reviewed_at !== null,
        trainerComment: row.trainer_comment,
        discomfortReport: parseDiscomfortReport(row.discomfort_entries),
        items: items
          .filter((item) => item.workout_id === row.id)
          .map((item) => {
            const exercise = Array.isArray(item.exercise) ? item.exercise[0] : item.exercise;
            return {
              name: exercise?.name ?? "운동",
              completed: item.completed,
              painScore: item.pain_score,
              numbness: item.numbness,
            };
          }),
      })),
      openAlertCount: alerts.filter((alert) => alert.acked_at === null).length,
    };
  } catch {
    return empty;
  }
}

export async function searchExercises(query: string): Promise<LoopExerciseOption[]> {
  const trimmed = query.trim();
  if (trimmed.length < 1) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("exercise_catalog")
      .select("id,name,measure_unit,is_assessment")
      .eq("status", "published")
      .ilike("name", `%${trimmed}%`)
      .order("name")
      .limit(8);
    if (error) return [];
    return ((data ?? []) as Array<{
      id: string;
      name: string;
      measure_unit: string | null;
      is_assessment: boolean;
    }>).map((row) => ({
      exerciseId: row.id,
      name: row.name,
      measureUnit: row.measure_unit,
      isAssessment: row.is_assessment,
      lastDone: false,
      lastPainScore: null,
    }));
  } catch {
    return [];
  }
}
