/**
 * 숙제 항목의 "횟수/시간" 라벨 해석.
 *
 * 숙제 항목은 DB `homework_items.target_reps` 한 문장으로 저장된다
 * ("10회 (각)", "30초 (각)", "10회 (5초 유지)"). 원장 화면에서 횟수·시간을
 * 조절할 때 이 문장을 그대로 다시 쓰면 음성 코치(lib/coach.ts)와 DB 백필
 * 규칙이 같은 방식으로 해석한다.
 */

export type RepsAmountKind = "reps" | "hold";

export interface RepsAmount {
  kind: RepsAmountKind;
  value: number;
  /** "각" — 좌우 한 번씩 */
  perSide: boolean;
  /** "10회 (5초 유지)" 의 5초처럼 한 번에 버티는 시간 */
  tempoSec: number | null;
}

export const REPS_MIN = 1;
export const REPS_MAX = 50;
export const HOLD_MIN = 1;
export const HOLD_MAX = 300;
export const HOLD_STEP_SEC = 5;
/** 화면에서 시간을 줄일 때의 실용 하한 (DB 하한은 1초) */
export const HOLD_UI_MIN = 5;

const DEFAULT_REPS = 10;
const DEFAULT_HOLD = 30;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** 라벨 → { 종류, 값, 각, 템포 }. 해석 불가하면 기본 10회. */
export function parseRepsAmount(label: string | null | undefined): RepsAmount {
  const text = (label ?? "").trim();
  const perSide = /각/.test(text);
  const hasReps = /회/.test(text);
  const hasSeconds = /초/.test(text);
  const first = Number(text.match(/(\d+(?:\.\d+)?)/)?.[1]);
  const tempo = Number(text.match(/(\d+)\s*초\s*유지/)?.[1]);

  if (hasSeconds && !hasReps) {
    const seconds = Number.isFinite(first) && first > 0 ? first : DEFAULT_HOLD;
    return { kind: "hold", value: clamp(seconds, HOLD_MIN, HOLD_MAX), perSide, tempoSec: null };
  }

  const reps = Number.isFinite(first) && first > 0 ? first : DEFAULT_REPS;
  return {
    kind: "reps",
    value: clamp(reps, REPS_MIN, REPS_MAX),
    perSide,
    tempoSec: Number.isFinite(tempo) && tempo > 0 ? clamp(tempo, 1, 60) : null,
  };
}

/** { 종류, 값 … } → 저장용 라벨. 음성 코치·DB 규칙이 읽는 표기 그대로. */
export function formatRepsAmount(amount: RepsAmount): string {
  if (amount.kind === "hold") {
    const seconds = clamp(amount.value, HOLD_MIN, HOLD_MAX);
    return `${seconds}초${amount.perSide ? " (각)" : ""}`;
  }
  const reps = clamp(amount.value, REPS_MIN, REPS_MAX);
  const notes: string[] = [];
  if (amount.perSide) notes.push("각");
  if (amount.tempoSec) notes.push(`${amount.tempoSec}초 유지`);
  return `${reps}회${notes.length > 0 ? ` (${notes.join(" · ")})` : ""}`;
}

/** 라벨의 값만 ±delta (회는 1회, 시간은 5초 단위). 한계는 DB CHECK 와 같다. */
export function stepRepsAmount(label: string, delta: number): string {
  const amount = parseRepsAmount(label);
  if (amount.kind === "hold") {
    return formatRepsAmount({
      ...amount,
      value: clamp(amount.value + delta * HOLD_STEP_SEC, HOLD_UI_MIN, HOLD_MAX),
    });
  }
  return formatRepsAmount({ ...amount, value: amount.value + delta });
}

/** 회 ↔ 초 전환. 전환 시 기본값(10회 / 30초)으로 시작한다. */
export function switchRepsAmountKind(label: string, kind: RepsAmountKind): string {
  const amount = parseRepsAmount(label);
  if (amount.kind === kind) return label;
  return formatRepsAmount({
    kind,
    value: kind === "hold" ? DEFAULT_HOLD : DEFAULT_REPS,
    perSide: amount.perSide,
    tempoSec: null,
  });
}

/** 카드에 크게 보이는 값 ("5회" / "30초"). */
export function repsAmountValueLabel(amount: RepsAmount): string {
  return `${amount.value}${amount.kind === "hold" ? "초" : "회"}`;
}

/**
 * 회원 화면에 보여줄 항목 수량. 원장이 저장한 문장이 있으면 그대로 보여주고,
 * 없으면 숫자 필드에서 만든다. (hold 운동이 "30회"로 보이던 문제 방지)
 */
export function formatHomeworkItemAmount(item: {
  target_reps?: string | null;
  reps?: number | null;
  durationSec?: number | null;
}): string | null {
  const label = item.target_reps?.trim();
  if (label) return label;
  if (item.reps != null) return `${item.reps}회`;
  if (item.durationSec != null) return `${item.durationSec}초`;
  return null;
}

/** 그 항목 한 세트에 걸리는 대략적인 초 (예상 소요 시간 계산용). */
export function estimateItemSetSeconds(item: {
  target_reps?: string | null;
  reps?: number | null;
  durationSec?: number | null;
  hold_seconds?: number | null;
  seconds_per_rep?: number | null;
}): number {
  if (item.durationSec != null && item.durationSec > 0) return item.durationSec;
  const amount = parseRepsAmount(item.target_reps ?? (item.reps != null ? `${item.reps}회` : null));
  if (amount.kind === "hold") {
    return item.hold_seconds != null && item.hold_seconds > 0 ? item.hold_seconds : amount.value;
  }
  return amount.value * Math.max(1, item.seconds_per_rep ?? 3);
}
