"use client";

import { useSyncExternalStore } from "react";

import {
  deriveDiscomfortAlertReasons,
  mergeDiscomfortEntries,
  pickTopDiscomfortEntry,
  type DiscomfortReport,
} from "@/lib/discomfort/body-maps";
import type { FrequencyKind, LoopFeel, PrecheckCondition, ReviewWorkout } from "@/lib/loop-types";

/* ────────────────────────────────────────────────────────────
 * 체험 모드 루프 저장소 (브라우저 localStorage 전용).
 *
 * /h/demo-token 에서 회원이 남긴 사전 체크·완료 설문을 /demo(원장) 화면이
 * 같은 브라우저에서 이어 볼 수 있게 해 준다. 실제 데이터는 저장하지 않는다.
 * 데모 시연(발표 9번 장표)을 위한 연결이며, 운영 경로는 각 서버 RPC 를 쓴다.
 * ──────────────────────────────────────────────────────────── */

const STORAGE_KEY = "hw-demo-loop-v1";

export interface DemoLoopWorkout {
  requestId: string;
  memberName: string;
  performedOn: string;
  createdAt: string;
  feel: LoopFeel;
  items: Array<{
    name: string;
    completed: boolean;
    painBodyPartId: string | null;
    painScore: number | null;
    numbness: boolean;
  }>;
  note: string | null;
  reviewed: boolean;
  comment: string | null;
  alerts: Array<{ id: string; reason: string; ackedAt: string | null }>;
  discomfortReport?: DiscomfortReport | null;
  liveOnly?: boolean;
}

export interface DemoLoopPlan {
  homeworkId: string;
  token: string;
  why: string;
  createdAt: string;
  memberName: string;
  items: Array<{
    exerciseId: string;
    name: string;
    targetSets: number;
    targetReps: string;
    frequencyKind: FrequencyKind;
  }>;
}

export interface DemoLoopState {
  seeded?: boolean;
  precheck: { condition: PrecheckCondition; pain: number | null; at: string } | null;
  plan: DemoLoopPlan | null;
  workouts: DemoLoopWorkout[];
}

const EMPTY: DemoLoopState = { precheck: null, plan: null, workouts: [] };

let cached: DemoLoopState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function parse(raw: string | null): DemoLoopState {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<DemoLoopState>;
    return {
      seeded: value.seeded === true,
      precheck: value.precheck ?? null,
      plan: value.plan ?? null,
      workouts: Array.isArray(value.workouts) ? (value.workouts as DemoLoopWorkout[]) : [],
    };
  } catch {
    return EMPTY;
  }
}

function load(): DemoLoopState {
  if (loaded) return cached;
  loaded = true;
  try {
    cached = parse(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function commit(next: DemoLoopState) {
  cached = next;
  loaded = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 공간이 없어도 화면 상태는 유지한다.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cached = parse(event.newValue);
    loaded = true;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDemoLoop(): DemoLoopState {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

export function readDemoLoop(): DemoLoopState {
  if (typeof window === "undefined") return EMPTY;
  return load();
}

export function saveDemoPrecheck(input: { condition: PrecheckCondition; pain: number | null }) {
  const current = readDemoLoop();
  commit({ ...current, precheck: { ...input, at: new Date().toISOString() } });
}

export function saveDemoPlan(plan: DemoLoopPlan) {
  const current = readDemoLoop();
  commit({ ...current, plan });
}

export function resetDemoLoopPlan() {
  const current = readDemoLoop();
  commit({ ...current, plan: null });
}

function buildDemoAlerts(
  requestId: string,
  items: DemoLoopWorkout["items"],
  discomfortReport: DiscomfortReport | null | undefined,
): DemoLoopWorkout["alerts"] {
  const reasons = new Set<string>();
  if (discomfortReport && discomfortReport.entries.length > 0) {
    for (const reason of deriveDiscomfortAlertReasons(discomfortReport.entries)) {
      reasons.add(reason);
    }
  }
  if (items.some((item) => (item.painScore ?? 0) >= 7)) {
    reasons.add("pain_high");
  }
  if (items.some((item) => item.numbness)) {
    reasons.add("numbness");
  }
  return [...reasons].sort().map((reason) => ({
    id: `demo-alert-${reason}-${requestId}`,
    reason,
    ackedAt: null,
  }));
}

export function recordDemoLiveDiscomfort(input: {
  memberName: string;
  requestId: string;
  report: DiscomfortReport;
  note: string | null;
  performedOn: string;
}): DemoLoopWorkout {
  const current = readDemoLoop();
  const existingIdx = current.workouts.findIndex(
    (workout) => workout.memberName === input.memberName && workout.performedOn === input.performedOn && !workout.reviewed,
  );
  const existing = existingIdx >= 0 ? current.workouts[existingIdx] : null;
  const mergedEntries = mergeDiscomfortEntries(existing?.discomfortReport?.entries ?? [], input.report.entries);
  const mergedReport: DiscomfortReport = { version: 1, entries: mergedEntries };
  const top = pickTopDiscomfortEntry(mergedEntries);
  const feelsHurt = mergedEntries.some((entry) => entry.symptom === "tingle");
  const feelsUneasy = !feelsHurt && mergedEntries.some((entry) => entry.symptom === "sharp");
  const feel: LoopFeel = feelsHurt ? "hurt" : feelsUneasy ? "uneasy" : existing?.feel ?? "uneasy";

  const baseItems: DemoLoopWorkout["items"] = existing?.items.length
    ? existing.items
    : [
        {
          name: top?.exercise_name ?? "오늘 운동",
          completed: false,
          painBodyPartId: top?.body_part_id ?? null,
          painScore: top?.pain_score ?? null,
          numbness: top?.symptom === "tingle",
        },
      ];

  const derivedAlerts = buildDemoAlerts(input.requestId, baseItems, mergedReport);
  const existingAlerts = existing?.alerts ?? [];
  const mergedAlerts = [...existingAlerts];
  for (const alert of derivedAlerts) {
    if (!mergedAlerts.some((prev) => prev.reason === alert.reason && !prev.ackedAt)) {
      mergedAlerts.push(alert);
    }
  }

  const nextNote = input.note?.trim()
    ? existing?.note && !existing.note.includes(input.note.trim())
      ? `${existing.note} / ${input.note.trim()}`
      : input.note.trim()
    : existing?.note ?? null;

  const updated: DemoLoopWorkout = {
    requestId: existing?.requestId ?? input.requestId,
    memberName: input.memberName,
    performedOn: input.performedOn,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    feel,
    items: baseItems,
    note: nextNote,
    reviewed: false,
    comment: existing?.comment ?? null,
    alerts: mergedAlerts,
    discomfortReport: mergedReport,
    liveOnly: existing ? existing.liveOnly : true,
  };

  const nextWorkouts =
    existingIdx >= 0
      ? [updated, ...current.workouts.filter((_, idx) => idx !== existingIdx)]
      : [updated, ...current.workouts];
  commit({ ...current, workouts: nextWorkouts.slice(0, 12) });
  return updated;
}

export function submitDemoWorkout(input: {
  memberName: string;
  requestId: string;
  feel: LoopFeel;
  performedOn: string;
  items: DemoLoopWorkout["items"];
  note: string | null;
  discomfortReport?: DiscomfortReport | null;
}): DemoLoopWorkout {
  const current = readDemoLoop();
  const existing = current.workouts.find((workout) => workout.requestId === input.requestId);
  if (existing) return existing;

  const isSameDayLiveOnly = (w: DemoLoopWorkout) =>
    w.liveOnly === true && w.memberName === input.memberName && w.performedOn === input.performedOn;
  const priorLiveOnly = current.workouts.find(isSameDayLiveOnly) ?? null;
  const carriedEntries = priorLiveOnly?.discomfortReport?.entries ?? [];
  const nextReport: DiscomfortReport | null =
    input.discomfortReport && input.discomfortReport.entries.length > 0
      ? input.discomfortReport
      : carriedEntries.length > 0
        ? { version: 1, entries: carriedEntries }
        : null;

  // 위험 알림은 운동 1건당 사유별로 한 번만 (서버 규칙과 같다).
  const alerts = buildDemoAlerts(input.requestId, input.items, nextReport);

  const workout: DemoLoopWorkout = {
    ...input,
    discomfortReport: nextReport,
    liveOnly: false,
    createdAt: new Date().toISOString(),
    reviewed: false,
    comment: null,
    alerts,
  };
  const remaining = current.workouts.filter((w) => !isSameDayLiveOnly(w));
  commit({ ...current, workouts: [workout, ...remaining].slice(0, 12) });
  return workout;
}

export function reviewDemoWorkout(requestId: string, comment: string | null) {
  const current = readDemoLoop();
  commit({
    ...current,
    workouts: current.workouts.map((workout) =>
      workout.requestId === requestId ? { ...workout, reviewed: true, comment } : workout,
    ),
  });
}

export function ackDemoAlert(alertId: string) {
  const current = readDemoLoop();
  commit({
    ...current,
    workouts: current.workouts.map((workout) => ({
      ...workout,
      alerts: workout.alerts.map((alert) =>
        alert.id === alertId ? { ...alert, ackedAt: new Date().toISOString() } : alert,
      ),
    })),
  });
}

/** 데모 목록에 기본으로 깔아 두는 합성 기록 — Red → Yellow → Normal 순으로 예외 알림이 먼저 보이도록. */
export function demoSeedWorkouts(): DemoLoopWorkout[] {
  const today = new Date();
  const dayBefore = new Date(today.getTime() - 86_400_000);
  const twoDaysBefore = new Date(today.getTime() - 2 * 86_400_000);
  const iso = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(date);
  const stamp = (date: Date) => date.toISOString();

  return [
    {
      requestId: "demo-seed-workout-1",
      memberName: "김선영",
      performedOn: iso(today),
      createdAt: stamp(today),
      feel: "hurt",
      items: [
        { name: "버드독", completed: true, painBodyPartId: "lower_back", painScore: 8, numbness: true },
        { name: "데드버그", completed: false, painBodyPartId: null, painScore: null, numbness: false },
      ],
      note: "버드독 할 때 오른쪽 허리가 찌릿해서 멈췄어요",
      reviewed: false,
      comment: null,
      alerts: [{ id: "demo-seed-alert-numbness-1", reason: "numbness", ackedAt: null }],
      discomfortReport: {
        version: 1,
        entries: [
          {
            view: "back_lumbar_pelvis",
            zone_id: "lumbar_right",
            body_part_id: "lower_back",
            side: "R",
            symptom: "tingle",
            pain_score: 8,
            score_source: "mapped",
            custom_area: null,
            homework_item_id: null,
            exercise_id: null,
            exercise_name: "버드독",
            source: "live",
          },
          {
            view: "back_lumbar_pelvis",
            zone_id: "glute_right",
            body_part_id: "glute",
            side: "R",
            symptom: "tight",
            pain_score: 3,
            score_source: "mapped",
            custom_area: null,
            homework_item_id: null,
            exercise_id: null,
            exercise_name: "버드독",
            source: "survey",
          },
        ],
      },
    },
    {
      requestId: "demo-seed-workout-2",
      memberName: "이서연",
      performedOn: iso(dayBefore),
      createdAt: stamp(dayBefore),
      feel: "uneasy",
      items: [
        { name: "엎드려 Y-레이즈", completed: true, painBodyPartId: "trapezius", painScore: 6, numbness: false },
      ],
      note: "오른쪽 목·승모 쪽이 시큰한 느낌이 있었어요",
      reviewed: false,
      comment: null,
      alerts: [{ id: "demo-seed-alert-sharp-2", reason: "sharp_discomfort", ackedAt: null }],
      discomfortReport: {
        version: 1,
        entries: [
          {
            view: "back_neck_shoulder",
            zone_id: "neck_trap_right",
            body_part_id: "trapezius",
            side: "R",
            symptom: "sharp",
            pain_score: 6,
            score_source: "mapped",
            custom_area: null,
            homework_item_id: null,
            exercise_id: null,
            exercise_name: "엎드려 Y-레이즈",
            source: "survey",
          },
        ],
      },
    },
    {
      requestId: "demo-seed-workout-3",
      memberName: "최영자",
      performedOn: iso(twoDaysBefore),
      createdAt: stamp(twoDaysBefore),
      feel: "good",
      items: [
        { name: "미니 스쿼트 (벽 지지)", completed: true, painBodyPartId: null, painScore: null, numbness: false },
        { name: "사이드 라잉 클램쉘", completed: true, painBodyPartId: null, painScore: null, numbness: false },
      ],
      note: null,
      reviewed: false,
      comment: null,
      alerts: [],
      discomfortReport: null,
    },
  ];
}

/** 데모 확인 목록: 기본 시드 + 브라우저에서 회원이 남긴 기록 */
export function buildDemoReviewQueue(): ReviewWorkout[] {
  return readDemoLoop().workouts.map((workout) => ({
    workoutId: workout.requestId,
    memberId: "demo-member-1",
    memberName: workout.memberName,
    performedOn: workout.performedOn,
    kind: "home" as const,
    feel: workout.feel,
    memberNote: workout.note,
    trainerComment: workout.comment,
    reviewed: workout.reviewed,
    items: workout.items.map((item) => ({
      name: item.name,
      completed: item.completed,
      painScore: item.painScore,
      numbness: item.numbness,
      painBodyPartId: item.painBodyPartId,
    })),
    alerts: workout.alerts,
    discomfortReport: workout.discomfortReport ?? null,
  }));
}

/** 원장 데모 화면을 처음 열 때 합성 기록을 store 에 한 번만 깔아 둔다. */
export function ensureDemoSeed() {
  const state = readDemoLoop();
  if (state.seeded) return;
  commit({
    ...state,
    seeded: true,
    workouts: [...state.workouts, ...demoSeedWorkouts().filter((seed) => !state.workouts.some((entry) => entry.requestId === seed.requestId))],
  });
}
