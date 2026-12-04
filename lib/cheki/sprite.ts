/**
 * 체키 픽셀 원본 — 팔레트, 얼굴 부품, 소품.
 * 좌표는 캐릭터 그리드(가로 24 × 세로 36) 기준. 몸통 x 5~18, 지우개 y 2~7, 밴드 y 8,
 * 몸 y 9~23, 연필깎은 부분 y 24~30 (심 끝 y 29~30).
 */
import type { BrowKey, DrawFn, EyeKey, Hex, MouthKey, Point } from "./types";

export const CHAR_W = 24;
export const CHAR_H = 36;

export const PALETTE = {
  outline: "#1d1d1d",
  brow: "#000000",
  browShade: "#b8b8b5",
  eraser: "#262626",
  band: "#c4c4c4",
  body: "#fbfbfa",
  bodyShade: "#e9e9e6",
  wood: "#ecdcc4",
  woodShade: "#dcc6a6",
  lead: "#4a4a4a",
  shadow: "#d9d6ce",
  pocket: "#9a9a96",
  cobalt: "#2563EB",
  red: "#E0352B",
  white: "#ffffff",
  blush: "#f29b9b",
  yellow: "#f2c14e",
  bandage: "#f1c896",
  bandagePad: "#dca06a",
  zzz: "#8a8a8a",
  ghost: "#dcdad4",
  flashRed: "#f7d3cf",
  bg: "#ecebe7",
} as const satisfies Record<string, Hex>;

export const rect = (x0: number, y0: number, w: number, h: number): Point[] => {
  const out: Point[] = [];
  for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) out.push([x, y]);
  return out;
};

/**
 * 눈썹 — 시그니처는 비대칭. 왼쪽(화면 기준)은 안쪽이 한 칸 내려가고,
 * 오른쪽은 바깥으로 올라가며 항상 왼쪽보다 높다. 두께 1px + 바로 아래 회색 그림자.
 */
export const BROWS: Record<BrowKey, readonly [readonly Point[], readonly Point[]]> = {
  base: [[[7, 14], [8, 14], [9, 15]], [[13, 13], [14, 12], [15, 12]]],
  twitch: [[[7, 14], [8, 14], [9, 15]], [[13, 12], [14, 11], [15, 11]]],
  strict: [[[7, 13], [8, 14], [9, 15]], [[13, 12], [14, 11], [15, 11]]],
  sus: [[[7, 14], [8, 15], [9, 15]], [[13, 11], [14, 10], [15, 10]]],
  sus2: [[[7, 14], [8, 15], [9, 15]], [[13, 10], [14, 9], [15, 9]]],
  happy: [[[7, 13], [8, 13], [9, 14]], [[13, 12], [14, 11], [15, 11]]],
  worry: [[[7, 15], [8, 15], [9, 14]], [[13, 12], [14, 13], [15, 13]]],
  sleepy: [[[7, 15], [8, 15], [9, 15]], [[13, 14], [14, 14], [15, 14]]],
};

/** 눈 — 기본은 2×2 꽉 찬 점 (흰자 없음) */
export const EYES: Record<EyeKey, readonly Point[]> = {
  dot: [[8, 17], [9, 17], [8, 18], [9, 18], [14, 17], [15, 17], [14, 18], [15, 18]],
  blink: [[8, 18], [9, 18], [14, 18], [15, 18]],
  look: [[9, 18], [10, 18], [9, 19], [10, 19], [15, 18], [16, 18], [15, 19], [16, 19]],
  sus: [[8, 18], [9, 18], [14, 17], [15, 17], [14, 18], [15, 18]],
  happy: [[7, 18], [8, 17], [9, 17], [10, 18], [13, 18], [14, 17], [15, 17], [16, 18]],
  line: [[7, 18], [8, 18], [9, 18], [14, 18], [15, 18], [16, 18]],
};

export const MOUTHS: Record<MouthKey, readonly Point[]> = {
  smirk: [[10, 21], [11, 21], [12, 21], [13, 20]],
  hmm: [[11, 21], [12, 21], [13, 21]],
  hmm2: [[10, 21], [11, 21], [12, 21]],
  flat: [[10, 21], [11, 21], [12, 21], [13, 21]],
  open: [[10, 20], [11, 20], [12, 20], [13, 20], [10, 21], [13, 21], [11, 22], [12, 22]],
  o: [[11, 20], [12, 20], [11, 21], [12, 21]],
  wavy: [[9, 21], [10, 20], [11, 21], [12, 20], [13, 21]],
  none: [],
};

export const MOUTH_OPEN_FILL: readonly Point[] = [[11, 21], [12, 21]];
export const BLUSH: readonly Point[] = [[6, 20], [7, 20], [16, 20], [17, 20]];
export const POCKET_LINE: readonly Point[] = [[13, 22], [14, 22], [15, 22], [16, 22]];

export const ARM_DOWN: readonly Point[] = [[4, 16], [3, 16], [3, 17], [2, 17]];
export const ARM_UP: readonly Point[] = [[4, 14], [3, 14], [3, 13], [2, 12]];

/** 오른손(2×2) 위치 프리셋 */
export const HAND = {
  pocket: [[14, 21], [15, 21], [14, 22], [15, 22]],
  lift: [[18, 15], [19, 15], [18, 16], [19, 16]],
  face: [[18, 17], [19, 17], [18, 18], [19, 18]],
  overhead: [[19, 3], [20, 3], [19, 4], [20, 4]],
  center: [[15, 23], [16, 23], [15, 24], [16, 24]],
  mouth: [[15, 20], [16, 20], [15, 21], [16, 21]],
  clock: [[14, 25], [15, 25], [14, 26], [15, 26]],
} as const satisfies Record<string, readonly Point[]>;

const P = PALETTE;

/* ───────────── 소품 ───────────── */

/** 빨간 네모 안경 (의심) — 렌즈 4×4 */
export const redGlasses = (dy = 0): DrawFn => (a) => {
  a.ring(7, 16, 4, 4, P.red, dy);
  a.ring(13, 16, 4, 4, P.red, dy);
  a.F([[11, 17], [12, 17], [6, 17], [17, 17]], P.red, dy);
};
export const redGlassesInHand: DrawFn = (a) => a.ring(15, 12, 4, 3, P.red);

/** 선글라스 (연속 달성) */
export const sunglasses = (dy = 0): DrawFn => (a) => {
  a.F(rect(7, 16, 4, 3), P.outline, dy);
  a.F(rect(13, 16, 4, 3), P.outline, dy);
  a.F([[11, 16], [12, 16], [6, 16], [17, 16]], P.outline, dy);
};
export const sunglassesInHand: DrawFn = (a) => {
  a.blob(rect(14, 12, 5, 2), P.outline);
  a.B(15, 12, P.white);
};

const GLINT_PATH: readonly Point[] = [[7, 16], [8, 16], [9, 16], [10, 16], [13, 16], [14, 16], [15, 16], [16, 16]];
/** 렌즈 위를 지나가는 반짝임 (i: 0~7) */
export const lensGlint = (i: number): DrawFn => (a) => {
  const [x, y] = GLINT_PATH[i % GLINT_PATH.length];
  a.B(x, y, P.white);
  if (i % 4 !== 3) a.B(x + 1, y + 1, P.white);
};

/** 레드카드 */
export const redCard = (x0: number, y0: number): DrawFn => (a) => {
  a.blob(rect(x0, y0, 4, 5), P.red);
  a.B(x0 + 1, y0 + 1, P.white);
};

/** 호루라기 */
export const whistle = (x0: number, y0: number): DrawFn => (a) => a.blob(rect(x0, y0, 3, 2), P.yellow);

/** 반창고 (손에 든 것) */
export const bandage = (x0: number, y0: number): DrawFn => (a) => {
  a.blob(rect(x0, y0, 6, 2), P.bandage);
  a.F([[x0 + 2, y0], [x0 + 3, y0], [x0 + 2, y0 + 1], [x0 + 3, y0 + 1]], P.bandagePad);
};

/** 화면 유리에 "탁" 붙은 큰 반창고 (월드 앞 레이어) */
export const screenBandage: DrawFn = (a) => {
  const pts: Point[] = [];
  const pad: Point[] = [];
  for (let i = 0; i < 13; i++) {
    for (let w = 0; w < 4; w++) {
      const p: Point = [-3 + i + w, 37 - i];
      pts.push(p);
      if (i >= 5 && i <= 7) pad.push(p);
    }
  }
  a.blob(pts, P.bandage, "Wo");
  pad.forEach(([x, y]) => a.Wo(x, y, P.bandagePad));
};

const CLOCK_HANDS: readonly (readonly Point[])[] = [
  [[2, 1], [2, 2], [3, 2]],
  [[2, 2], [3, 2], [2, 3]],
  [[2, 2], [2, 3], [1, 2]],
  [[2, 2], [1, 2], [2, 1]],
];
/** 알람시계. layer 'U' 면 바닥에 놓인 시계 */
export const alarmClock = (x0: number, y0: number, shiftX = 0, layer: "B" | "U" = "B", hands = 0): DrawFn => (a) => {
  const X = x0 + shiftX;
  const write = a[layer];
  const face = rect(X, y0, 5, 5).filter(([x, y]) => !((x === X || x === X + 4) && (y === y0 || y === y0 + 4)));
  a.blob(face, P.white, layer);
  CLOCK_HANDS[hands % 4].forEach(([p, q]) => write(X + p, y0 + q, P.outline));
  write(X - 1, y0 - 1, P.outline);
  write(X + 5, y0 - 1, P.outline);
};

/* ───────────── 효과 ───────────── */

export const sparkles = (t: number): DrawFn => (a) => {
  const plus = (x: number, y: number) =>
    ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const).forEach(([p, q]) => a.Wo(x + p, y + q, P.cobalt));
  if (t % 4 < 2) {
    plus(-2, 6);
    plus(24, 4);
  } else {
    plus(25, 12);
    plus(-2, 14);
  }
};

export const sweatDrop = (t: number): DrawFn => (a) => {
  const y = 8 + (t % 5);
  ([[20, y], [19, y + 1], [20, y + 1], [21, y + 1], [20, y + 2]] as const).forEach(([x, yy]) => a.B(x, yy, P.cobalt));
};

export const zzz = (t: number): DrawFn => (a) => {
  const y = 4 - (t % 6);
  ([[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]] as const).forEach(([p, q]) => a.Wo(21 + p, y + q, P.zzz));
};
