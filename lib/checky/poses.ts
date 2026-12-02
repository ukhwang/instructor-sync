import type { CheckyState } from "./states";

/**
 * 체키 8종 포즈와 반복 동작 데이터(viewBox 0 0 64 64 기준, 단위 = SVG 사용자 좌표).
 * 컴포넌트는 이 값을 motion 의 animate 대상으로만 넘긴다. 모든 움직임은 transform/opacity 이고,
 * 팔·입은 같은 명령 구조의 path 를 바꿔 끼워(morph) 자연스럽게 이어진다.
 */

type Pt = readonly [number, number];

export interface ArmPose {
  /** 어깨 */
  readonly s: Pt;
  /** 팔꿈치 곡선 제어점 */
  readonly c: Pt;
  /** 손 */
  readonly e: Pt;
  /** 손가락 두 개 */
  readonly f1: Pt;
  readonly f2: Pt;
}

export type BrowPose = {
  readonly y: number;
  readonly rotate: number;
};

export interface CheckyPose {
  /** 전신: 기울기·위치 (기준점 = 몸 중심 32,33) */
  readonly figure: { readonly x: number; readonly y: number; readonly rotate: number };
  /** 연필 몸통(지우개·몸통·심·얼굴·팔) 비율 (기준점 = 심 끝 32,55) */
  readonly upper: { readonly scaleX: number; readonly scaleY: number };
  readonly legL: number;
  readonly legR: number;
  readonly armL: ArmPose;
  readonly armR: ArmPose;
  readonly browL: BrowPose;
  readonly browR: BrowPose;
  readonly eyes: { readonly x: number; readonly y: number; readonly scaleY: number };
  readonly mouth: string;
  /** 체크카드(오른손 기준 좌표계) */
  readonly card: { readonly x: number; readonly y: number; readonly rotate: number; readonly opacity: number };
  readonly sparkle: { readonly opacity: number; readonly scale: number };
  readonly dots: number;
  /** 빼꼼용 가림막(0 = 가림, 1 = 안 가림) */
  readonly ledge: number;
}

export const PIVOTS = {
  figure: [32, 33],
  upper: [32, 55],
  legL: [27, 47.5],
  legR: [37, 47.5],
  armL: [22, 29.5],
  armR: [42, 29.5],
  eyes: [32, 28.5],
  browL: [27.5, 24.2],
  browR: [36.5, 24.2],
} as const satisfies Record<string, Pt>;

/** 빼꼼할 때 가림막 선의 높이(y). 이 아래는 잘려 보이지 않는다. */
export const LEDGE_Y = 52;

export function armPath(arm: ArmPose): string {
  const p = (pt: Pt) => `${pt[0]} ${pt[1]}`;
  return `M${p(arm.s)} Q${p(arm.c)} ${p(arm.e)} M${p(arm.e)} L${p(arm.f1)} M${p(arm.e)} L${p(arm.f2)}`;
}

/** 입: 항상 M + Q + Q 구조(모양이 달라도 morph 가능) */
const MOUTH = {
  stern: "M29 34.6 Q32 33.6 35 34.6 Q35 34.6 35 34.6",
  frown: "M29 35.2 Q32 33.2 35 35.2 Q35 35.2 35 35.2",
  grin: "M29 33.4 Q32 38 35 33.4 Q32 34.6 29 33.4",
  skew: "M30 34.9 Q32.2 34.9 34.4 33.9 Q34.4 33.9 34.4 33.9",
  yawn: "M30.4 34 Q32 37.6 33.6 34 Q32 32.6 30.4 34",
  wobble: "M29 34.4 Q30.5 35.8 32 34.4 Q33.5 33 35 34.4",
} as const;

const ARM_DOWN_L: ArmPose = { s: [22, 29.5], c: [17.5, 31.5], e: [16, 37], f1: [14.4, 39.2], f2: [17.2, 39.6] };
const ARM_DOWN_R: ArmPose = { s: [42, 29.5], c: [46.5, 31.5], e: [48, 37], f1: [49.6, 39.2], f2: [46.8, 39.6] };

const NEUTRAL_BROW: BrowPose = { y: 0, rotate: 0 };
const CARD_HIDDEN = { x: 51, y: 42, rotate: 8, opacity: 0 } as const;
const SPARKLE_OFF = { opacity: 0, scale: 0.4 } as const;

export const POSES: Readonly<Record<CheckyState, CheckyPose>> = {
  idle: {
    figure: { x: 0, y: 0, rotate: 0 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 0,
    legR: 0,
    armL: ARM_DOWN_L,
    armR: ARM_DOWN_R,
    browL: NEUTRAL_BROW,
    browR: NEUTRAL_BROW,
    eyes: { x: 0, y: 0, scaleY: 1 },
    mouth: MOUTH.stern,
    card: { x: 51, y: 42.5, rotate: 8, opacity: 1 },
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 1,
  },
  walk: {
    figure: { x: 0, y: 0, rotate: 2.5 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 0,
    legR: 0,
    armL: ARM_DOWN_L,
    armR: ARM_DOWN_R,
    browL: { y: 0.3, rotate: 4 },
    browR: { y: 0.3, rotate: -4 },
    eyes: { x: 0.9, y: 0, scaleY: 1 },
    mouth: MOUTH.stern,
    card: { x: 51, y: 42.5, rotate: 8, opacity: 1 },
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 1,
  },
  peek: {
    figure: { x: 0, y: 18, rotate: 0 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 0,
    legR: 0,
    armL: { s: [22, 29.5], c: [18.5, 30], e: [17, 33.2], f1: [15.2, 32.4], f2: [15.6, 34.6] },
    armR: { s: [42, 29.5], c: [45.5, 30], e: [47, 33.2], f1: [48.8, 32.4], f2: [48.4, 34.6] },
    browL: { y: -0.8, rotate: 6 },
    browR: { y: -0.8, rotate: -6 },
    eyes: { x: 0, y: 0, scaleY: 1.1 },
    mouth: MOUTH.stern,
    card: CARD_HIDDEN,
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 0,
  },
  nudge: {
    figure: { x: 0, y: 0, rotate: 0 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 0,
    legR: 0,
    armL: { s: [22, 30], c: [26.5, 39], e: [37.5, 37], f1: [39, 35.4], f2: [39.6, 38.2] },
    armR: { s: [42, 30], c: [37.5, 39], e: [26.5, 37], f1: [25, 35.4], f2: [24.4, 38.2] },
    browL: { y: 1.1, rotate: 12 },
    browR: { y: 1.1, rotate: -12 },
    eyes: { x: 0, y: 0.4, scaleY: 0.55 },
    mouth: MOUTH.frown,
    card: { x: 50, y: 33, rotate: -12, opacity: 1 },
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 1,
  },
  cheer: {
    figure: { x: 0, y: 0, rotate: 0 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 14,
    legR: -14,
    armL: { s: [22, 29.5], c: [17, 24], e: [14, 17.5], f1: [12, 15.8], f2: [14.6, 15] },
    armR: { s: [42, 29.5], c: [47, 24], e: [50, 17.5], f1: [52, 15.8], f2: [49.4, 15] },
    browL: { y: -1.8, rotate: -16 },
    browR: { y: -1.8, rotate: 16 },
    eyes: { x: 0, y: -0.3, scaleY: 1 },
    mouth: MOUTH.grin,
    card: CARD_HIDDEN,
    sparkle: { opacity: 1, scale: 1 },
    dots: 0,
    ledge: 1,
  },
  think: {
    figure: { x: 0, y: 0, rotate: -3 },
    upper: { scaleX: 1, scaleY: 1 },
    legL: 0,
    legR: -6,
    armL: ARM_DOWN_L,
    armR: { s: [42, 30], c: [45.5, 37.5], e: [36.5, 37], f1: [35, 35.6], f2: [35.2, 38.4] },
    browL: { y: -1.8, rotate: -6 },
    browR: { y: 0.5, rotate: 5 },
    eyes: { x: -1.2, y: -1, scaleY: 1 },
    mouth: MOUTH.skew,
    card: CARD_HIDDEN,
    sparkle: SPARKLE_OFF,
    dots: 1,
    ledge: 1,
  },
  stretch: {
    figure: { x: 0, y: 0, rotate: 0 },
    upper: { scaleX: 0.96, scaleY: 1.04 },
    legL: 0,
    legR: 0,
    armL: { s: [22, 29.5], c: [13.5, 24], e: [16, 10], f1: [14.2, 8.2], f2: [17.4, 7.8] },
    armR: { s: [42, 29.5], c: [50.5, 24], e: [48, 10], f1: [49.8, 8.2], f2: [46.6, 7.8] },
    browL: { y: -1, rotate: -12 },
    browR: { y: -1, rotate: 12 },
    eyes: { x: 0, y: 0, scaleY: 0.15 },
    mouth: MOUTH.yawn,
    card: CARD_HIDDEN,
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 1,
  },
  rest: {
    figure: { x: 0, y: 15, rotate: -90 },
    upper: { scaleX: 0.86, scaleY: 1 },
    legL: 22,
    legR: -8,
    armL: { s: [22, 29.5], c: [18.5, 34], e: [19, 40], f1: [17.6, 42.2], f2: [20.4, 42.4] },
    armR: { s: [42, 29.5], c: [45.5, 34], e: [45, 40], f1: [46.4, 42.2], f2: [43.6, 42.4] },
    browL: { y: 0.7, rotate: -14 },
    browR: { y: 0.7, rotate: 14 },
    eyes: { x: 0, y: 0.3, scaleY: 0.15 },
    mouth: MOUTH.wobble,
    card: CARD_HIDDEN,
    sparkle: SPARKLE_OFF,
    dots: 0,
    ledge: 1,
  },
};

/** 반복 동작 키프레임. 모든 키프레임은 중립값(0 또는 1)에서 시작해 상태가 바뀔 때 튀지 않는다(빼꼼 등장만 예외). */
export interface LoopTrack {
  readonly values: Readonly<Record<string, readonly number[]>>;
  readonly duration: number;
  readonly repeat: number;
  readonly repeatDelay?: number;
  readonly times?: readonly number[];
  readonly ease?: "linear" | "easeInOut";
  readonly delay?: number;
}

export type LoopPart = "figure" | "upper" | "legL" | "legR" | "armL" | "armR" | "eyes" | "sparkle";

export const LOOP_NEUTRAL: Readonly<Record<LoopPart, Readonly<Record<string, number>>>> = {
  figure: { y: 0, rotate: 0 },
  upper: { scaleY: 1 },
  legL: { rotate: 0 },
  legR: { rotate: 0 },
  armL: { rotate: 0 },
  armR: { rotate: 0 },
  eyes: { x: 0 },
  sparkle: { scale: 1, rotate: 0 },
};

const INF = Number.POSITIVE_INFINITY;

export const LOOPS: Readonly<Record<CheckyState, Partial<Record<LoopPart, LoopTrack>>>> = {
  idle: {
    upper: { values: { scaleY: [1, 1.03, 1] }, duration: 3.2, repeat: INF, ease: "easeInOut" },
    armR: { values: { rotate: [0, 6, -5, 4, 0] }, duration: 1.1, repeat: INF, repeatDelay: 4.6, ease: "easeInOut" },
  },
  walk: {
    figure: { values: { y: [0, -1.4, 0, -1.4, 0] }, duration: 0.64, repeat: INF, ease: "linear" },
    legL: { values: { rotate: [0, 18, 0, -18, 0] }, duration: 0.64, repeat: INF, ease: "linear" },
    legR: { values: { rotate: [0, -18, 0, 18, 0] }, duration: 0.64, repeat: INF, ease: "linear" },
    armL: { values: { rotate: [0, -10, 0, 10, 0] }, duration: 0.64, repeat: INF, ease: "linear" },
    armR: { values: { rotate: [0, 8, 0, -8, 0] }, duration: 0.64, repeat: INF, ease: "linear" },
  },
  peek: {
    figure: { values: { y: [16, 16, 0] }, times: [0, 0.35, 1], duration: 0.9, repeat: 0, ease: "easeInOut" },
    eyes: {
      values: { x: [0, -1.7, -1.7, 1.7, 1.7, 0] },
      duration: 2.2,
      repeat: INF,
      repeatDelay: 2.6,
      ease: "easeInOut",
      delay: 0.9,
    },
  },
  nudge: {
    figure: { values: { y: [0, -1.8, 0, 0] }, times: [0, 0.2, 0.4, 1], duration: 0.9, repeat: INF, repeatDelay: 0.35 },
    legR: { values: { rotate: [0, -16, 0, 0] }, times: [0, 0.2, 0.4, 1], duration: 0.9, repeat: INF, repeatDelay: 0.35 },
  },
  cheer: {
    figure: {
      values: { y: [0, -10, 0, -7, 0] },
      times: [0, 0.22, 0.45, 0.66, 0.86],
      duration: 1.3,
      repeat: 0,
      ease: "easeInOut",
    },
    armL: { values: { rotate: [0, -12, 0] }, duration: 0.5, repeat: 3, ease: "easeInOut" },
    armR: { values: { rotate: [0, 12, 0] }, duration: 0.5, repeat: 3, ease: "easeInOut" },
    sparkle: { values: { scale: [1, 1.15, 1], rotate: [0, 8, 0] }, duration: 1.4, repeat: INF, ease: "easeInOut" },
  },
  think: {
    figure: { values: { rotate: [0, 1.6, 0] }, duration: 0.8, repeat: INF, repeatDelay: 0.6, ease: "easeInOut" },
    armR: { values: { rotate: [0, -5, 0] }, duration: 0.8, repeat: INF, repeatDelay: 0.6, ease: "easeInOut" },
    eyes: { values: { x: [0, 2.4, 2.4, 0] }, duration: 3.2, repeat: INF, repeatDelay: 1, ease: "easeInOut" },
  },
  stretch: {
    upper: {
      values: { scaleY: [1, 1.1, 1.1, 1] },
      times: [0, 0.35, 0.7, 1],
      duration: 2.6,
      repeat: INF,
      repeatDelay: 1.4,
      ease: "easeInOut",
    },
    armL: { values: { rotate: [0, -7, 0] }, duration: 2.6, repeat: INF, repeatDelay: 1.4, ease: "easeInOut" },
    armR: { values: { rotate: [0, 7, 0] }, duration: 2.6, repeat: INF, repeatDelay: 1.4, ease: "easeInOut" },
  },
  rest: {
    upper: { values: { scaleY: [1, 1.025, 1] }, duration: 3.6, repeat: INF, ease: "easeInOut" },
  },
};

/** 깜빡임이 어울리는 상태(눈을 감고 있는 기지개·휴식 제외) */
export function canBlink(state: CheckyState): boolean {
  return POSES[state].eyes.scaleY >= 0.5;
}

/** 숫자 개수를 세어 path 끼리 morph 가 가능한지(구조가 같은지) 확인할 때 쓴다. */
export function pathShape(d: string): string {
  return d.replace(/-?\d*\.?\d+/g, "#").replace(/\s+/g, " ").trim();
}
