"use client";

import { useSyncExternalStore } from "react";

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
  /** correctedAt: 회원이 통증·저림을 고쳐 다시 보내 알림 조건이 더는 맞지 않음 (데이터 v7). 알림은 남긴다. */
  alerts: Array<{ id: string; reason: string; ackedAt: string | null; correctedAt?: string | null }>;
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

export function submitDemoWorkout(input: {
  memberName: string;
  requestId: string;
  feel: LoopFeel;
  performedOn: string;
  items: DemoLoopWorkout["items"];
  note: string | null;
}): DemoLoopWorkout {
  const current = readDemoLoop();
  const existing = current.workouts.find((workout) => workout.requestId === input.requestId);
  if (existing) return existing;

  // 위험 알림은 운동 1건당 사유별로 한 번만 (서버 규칙과 같다).
  const alerts: DemoLoopWorkout["alerts"] = [];
  if (input.items.some((item) => (item.painScore ?? 0) >= 7)) {
    alerts.push({ id: `demo-alert-h-${input.requestId}`, reason: "pain_high", ackedAt: null });
  }
  if (input.items.some((item) => item.numbness)) {
    alerts.push({ id: `demo-alert-n-${input.requestId}`, reason: "numbness", ackedAt: null });
  }

  const workout: DemoLoopWorkout = {
    ...input,
    createdAt: new Date().toISOString(),
    reviewed: false,
    comment: null,
    alerts,
  };
  commit({ ...current, workouts: [workout, ...current.workouts].slice(0, 12) });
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

/** 데모 목록에 기본으로 깔아 두는 합성 기록 — 발표에서 예외 알림이 먼저 보이도록. */
export function demoSeedWorkouts(): DemoLoopWorkout[] {
  const today = new Date();
  const dayBefore = new Date(today.getTime() - 86_400_000);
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
      note: "허리가 아파서 두 번째 동작은 못 했어요",
      reviewed: false,
      comment: null,
      alerts: [
        { id: "demo-seed-alert-1", reason: "pain_high", ackedAt: null },
        { id: "demo-seed-alert-2", reason: "numbness", ackedAt: null },
      ],
    },
    {
      requestId: "demo-seed-workout-2",
      memberName: "최영자",
      performedOn: iso(dayBefore),
      createdAt: stamp(dayBefore),
      feel: "good",
      items: [
        { name: "미니 스쿼트 (벽 지지)", completed: true, painBodyPartId: null, painScore: null, numbness: false },
        { name: "사이드 라잉 클램쉘", completed: true, painBodyPartId: null, painScore: null, numbness: false },
      ],
      note: null,
      reviewed: false,
      comment: null,
      alerts: [],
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
