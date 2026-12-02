/**
 * 체키(연필 버디) 상태 머신 — 순수 로직만 둔다(React·DOM 없음, node --test 대상).
 *
 * 규칙
 * - 한 상태는 최소 6~8초(진입할 때 무작위로 정함) 머문 뒤에만 다른 상태로 바뀐다.
 * - 기다리는 동안 들어온 요청은 pending 하나로 모아 두었다가 머무는 시간이 끝나면 적용한다.
 * - walk 는 '이동 중'이라 시간 대신 도착(arrive)으로 끝난다.
 * - urgent 요청(제출 완료 cheer, 몸통 탭, 라우트 이동)은 머무는 시간과 상관없이 바로 바뀐다.
 */

export const CHECKY_STATES = ["idle", "walk", "peek", "nudge", "cheer", "think", "stretch", "rest"] as const;
export type CheckyState = (typeof CHECKY_STATES)[number];

export const MIN_DWELL_MS = 6000;
export const MAX_DWELL_MS = 8000;

/** pending 이 여러 번 들어올 때 무엇을 남길지 정하는 우선순위(높을수록 우선). */
export const STATE_PRIORITY: Readonly<Record<CheckyState, number>> = {
  idle: 0,
  rest: 0,
  peek: 1,
  stretch: 1,
  think: 2,
  nudge: 2,
  walk: 3,
  cheer: 4,
};

export type CheckyRequestKind = "ambient" | "urgent";

export interface CheckyMachine {
  readonly state: CheckyState;
  readonly enteredAt: number;
  readonly dwellMs: number;
  readonly pending: CheckyState | null;
}

export type RandomFn = () => number;

export function isCheckyState(value: unknown): value is CheckyState {
  return typeof value === "string" && (CHECKY_STATES as readonly string[]).includes(value);
}

export function dwellFor(rand: RandomFn): number {
  const r = Math.min(1, Math.max(0, rand()));
  return Math.round(MIN_DWELL_MS + r * (MAX_DWELL_MS - MIN_DWELL_MS));
}

export function createMachine(state: CheckyState, now: number, rand: RandomFn): CheckyMachine {
  return { state, enteredAt: now, dwellMs: dwellFor(rand), pending: null };
}

function enter(state: CheckyState, now: number, rand: RandomFn): CheckyMachine {
  return createMachine(state, now, rand);
}

/** 지금 상태를 떠나도 되기까지 남은 시간(ms). walk 는 도착 전까지 떠날 수 없다(Infinity). */
export function remainingDwell(machine: CheckyMachine, now: number): number {
  if (machine.state === "walk") return Number.POSITIVE_INFINITY;
  return Math.max(0, machine.enteredAt + machine.dwellMs - now);
}

export function requestState(
  machine: CheckyMachine,
  next: CheckyState,
  now: number,
  rand: RandomFn,
  kind: CheckyRequestKind = "ambient",
): CheckyMachine {
  if (kind === "urgent") {
    if (next === machine.state && next !== "walk") return { ...machine, pending: null };
    return enter(next, now, rand);
  }
  if (next === machine.state) return machine;
  if (remainingDwell(machine, now) === 0) return enter(next, now, rand);

  const pending = machine.pending;
  if (pending === null || STATE_PRIORITY[next] >= STATE_PRIORITY[pending]) {
    return { ...machine, pending: next };
  }
  return machine;
}

/** 머무는 시간이 끝났으면 pending 을 적용한다. 바뀐 게 없으면 같은 객체를 돌려준다. */
export function tickMachine(machine: CheckyMachine, now: number, rand: RandomFn): CheckyMachine {
  if (machine.pending === null) return machine;
  if (remainingDwell(machine, now) > 0) return machine;
  return enter(machine.pending, now, rand);
}

/** 이동이 끝났을 때. pending 이 있으면(예: 걷는 중 로딩이 보임) 그것이 도착 동작보다 우선한다. */
export function arriveMachine(
  machine: CheckyMachine,
  arrival: CheckyState,
  now: number,
  rand: RandomFn,
): CheckyMachine {
  const next = machine.pending && STATE_PRIORITY[machine.pending] > STATE_PRIORITY[arrival] ? machine.pending : arrival;
  return enter(next, now, rand);
}

export function pickOne<T>(items: readonly T[], rand: RandomFn, avoid?: T): T {
  if (items.length === 0) throw new Error("pickOne: empty list");
  const pool = items.length > 1 && avoid !== undefined ? items.filter((item) => item !== avoid) : items;
  const index = Math.min(pool.length - 1, Math.floor(Math.max(0, rand()) * pool.length));
  return pool[index];
}
