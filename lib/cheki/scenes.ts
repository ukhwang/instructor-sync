/**
 * 체키 장면 타임라인 — 확정본 (2026-12-04).
 * 공통 뼈대: 주머니 뒤적 → 소품 꺼냄 → 장면 고유 모션 → 대기(holdFrom~끝, 유한 반복).
 * 재생 속도는 7fps 고정 (하찮음의 핵심이므로 올리지 않는다).
 */
import {
  HAND,
  PALETTE as P,
  alarmClock,
  bandage,
  lensGlint,
  redCard,
  redGlasses,
  redGlassesInHand,
  screenBandage,
  sparkles,
  sunglasses,
  sunglassesInHand,
  sweatDrop,
  whistle,
  zzz,
} from "./sprite";
import type { ChekiScene, DrawFn, FrameState, Point, SceneDef } from "./types";

export const CHEKI_FPS = 7;

const frame = (o: Partial<FrameState> = {}): FrameState => ({
  dx: 0,
  dy: 0,
  brow: "base",
  eye: "dot",
  mouth: "smirk",
  front: null,
  zoom: 1,
  k: 0,
  ...o,
});

const bob = (t: number) => [0, 0, 1, 1][t % 4];
const combine = (...fns: (DrawFn | undefined)[]): DrawFn => (a) => fns.forEach((f) => f?.(a));

/** 4프레임 공통 구간: 주머니를 보고 손을 넣어 뒤적인다 (t0 부터) */
const pocket = (t: number, t0: number, o: Partial<FrameState> = {}): FrameState =>
  frame({ eye: "look", front: HAND.pocket, dx: t - t0 >= 2 ? t % 2 : 0, label: "주머니 뒤적", ...o });

/* ───────── 기본 대기 ───────── */
const idle: SceneDef = {
  name: "기본",
  moment: "대기 · 말풍선 옆",
  length: 16,
  holdFrom: 0,
  frame: (t) => frame({ dy: bob(t), eye: t % 16 === 0 ? "blink" : "dot", brow: t % 16 === 8 || t % 16 === 9 ? "twitch" : "base" }),
};

/* ───────── 의심 (광각) ───────── */
const ZOOM_IN = [1, 1.35, 1.9, 2.35, 2.55, 2.45];
const suspicious: SceneDef = {
  name: "의심",
  moment: "숙제 완료 체크 (가끔 랜덤)",
  length: 61,
  holdFrom: 39,
  frame: (t) => {
    if (t < 4) return frame({ dy: bob(t), label: "흠..." });
    if (t < 8) return pocket(t, 4);
    if (t < 10) return frame({ front: HAND.lift, brow: "strict", draw: redGlassesInHand });
    if (t < 12) return frame({ front: HAND.face, brow: "strict", draw: redGlasses(t === 10 ? -1 : 0) });
    if (t < 16) return frame({ brow: "strict", mouth: "hmm", draw: redGlasses() });
    if (t < 18) return frame({ brow: "sus", eye: "sus", mouth: "hmm", draw: redGlasses() });
    if (t < 24)
      return frame({ brow: "sus", eye: "sus", mouth: "hmm", zoom: ZOOM_IN[t - 18], k: Math.min(0.55, (t - 18) * 0.12), draw: redGlasses() });
    if (t < 36)
      return frame({
        eye: "sus",
        mouth: t % 4 < 2 ? "hmm" : "hmm2",
        brow: t % 6 < 3 ? "sus" : "sus2",
        zoom: 2.45,
        k: 0.55,
        draw: combine(redGlasses(), lensGlint((t - 24) % 8)),
        label: "진짜 했어?",
      });
    if (t < 39)
      return frame({ brow: "sus", eye: "sus", mouth: "hmm", zoom: [1.7, 1.2, 1][t - 36], k: [0.3, 0.1, 0][t - 36], draw: redGlasses() });
    return frame({ brow: "strict", mouth: "hmm", dy: bob(t), eye: t % 16 === 0 ? "blink" : "dot", draw: redGlasses() });
  },
};

/* ───────── 레드카드 (번쩍 + 흔들림) ───────── */
const redMarks = (t: number): DrawFn => (a) => {
  if (t % 2 !== 0) return;
  ([[24, -1], [24, 0], [24, 2], [26, -1], [26, 0], [26, 2]] as const).forEach(([x, y]) => a.Wo(x, y, P.red));
};
const SHAKE: readonly Point[] = [[1, 0], [-1, 1], [1, -1], [-1, 0]];
const redCardScene: SceneDef = {
  name: "레드카드",
  moment: "경고 · 숙제 연속 밀림",
  length: 27,
  holdFrom: 15,
  frame: (t) => {
    const stern = { brow: "strict", mouth: "flat" } as const;
    if (t < 4) return frame({ ...stern, dy: bob(t), label: "또 밀렸네?" });
    if (t < 8) return pocket(t, 4, stern);
    if (t === 8) return frame({ ...stern, front: HAND.lift, draw: redCard(15, 9) });
    if (t === 9) return frame({ ...stern, front: HAND.lift, sy: 0.85, sx: 1.1, draw: redCard(15, 9) });
    if (t === 10) return frame({ front: HAND.overhead, brow: "sus2", eye: "sus", mouth: "flat", sy: 1.15, sx: 0.9, draw: redCard(19, -3) });
    if (t < 15)
      return frame({
        front: HAND.overhead,
        brow: "sus2",
        eye: "sus",
        mouth: "flat",
        shake: SHAKE[t - 11],
        flash: t < 13 ? P.flashRed : null,
        draw: redCard(19, -2),
        world: redMarks(t),
        label: "경고!",
      });
    return frame({
      front: HAND.overhead,
      brow: t % 6 < 3 ? "sus2" : "strict",
      eye: "sus",
      mouth: "flat",
      dy: bob(t),
      draw: redCard(19 + (t % 4 < 2 ? 0 : 1), -2),
      world: redMarks(t),
    });
  },
};

/* ───────── 체크! (연필로 체크 그리기 → 점프 스핀) ───────── */
const CHECK_PATH: readonly Point[] = [[-6, -2], [-5, -1], [-4, 0], [-3, 1], [-2, 2], [-1, 1], [0, 0], [1, -1], [2, -2], [3, -3], [4, -4], [5, -5]];
const checkTrail = (n: number): DrawFn => (a) => {
  for (let i = 0; i < n; i++) {
    const [px, py] = CHECK_PATH[i];
    a.U(11 + px, 30 + py, P.cobalt);
    a.U(12 + px, 30 + py, P.cobalt);
  }
};
const SPIN_DY = [-4, -7, -9, -10, -10, -9, -7, -5, -3];
const SPIN_SX = [1, 0.6, 0.15, -0.4, -1, -0.4, 0.15, 0.6, 1];
const check: SceneDef = {
  name: "체크!",
  moment: "숙제 완료 제출 성공",
  length: 41,
  holdFrom: 29,
  frame: (t) => {
    if (t < 3) return frame({ dy: [0, 1, 1][t] });
    if (t < 5) {
      const dx = t === 3 ? -3 : -6;
      const dy = t === 3 ? -1 : -2;
      return frame({ dx, dy, gy: dy, brow: "strict", eye: "look", mouth: "o" });
    }
    if (t < 17) {
      const [px, py] = CHECK_PATH[t - 5];
      return frame({ dx: px, dy: py, gy: py, brow: "strict", eye: "look", mouth: "o", under: checkTrail(t - 4), label: "슥슥" });
    }
    const happy = { dx: 5, gy: -3, eye: "happy", brow: "happy", mouth: "open", under: checkTrail(CHECK_PATH.length) } as const;
    if (t < 26) return frame({ ...happy, dy: SPIN_DY[t - 17], sx: SPIN_SX[t - 17], up: true, label: "체크!" });
    if (t === 26) return frame({ ...happy, dy: -3, sy: 0.72, sx: 1.25, blush: true, world: sparkles(t) });
    if (t === 27) return frame({ ...happy, dy: -3, sy: 1.1, sx: 0.92, blush: true, world: sparkles(t) });
    if (t === 28) return frame({ ...happy, dy: -3, blush: true, world: sparkles(t) });
    return frame({ dx: 5, dy: -3 + bob(t), gy: -3, brow: "happy", blush: true, under: checkTrail(CHECK_PATH.length), world: sparkles(t) });
  },
};

/* ───────── 호루라기 (박자 펀치 줌) ───────── */
const whistleScene: SceneDef = {
  name: "호루라기",
  moment: "운동 시작 · 카운트",
  length: 36,
  holdFrom: 12,
  frame: (t) => {
    if (t < 4) return frame({ dy: bob(t) });
    if (t < 8) return pocket(t, 4);
    if (t < 10) return frame({ front: HAND.lift, brow: "strict", draw: whistle(15, 12) });
    if (t < 12) return frame({ front: HAND.mouth, brow: "strict", mouth: "none", blush: true, draw: whistle(11, 20) });
    const b = (t - 12) % 4;
    const waves: DrawFn = (a) => {
      if (b < 2) ([[18, 19], [19, 20], [18, 21]] as const).forEach(([x, y]) => a.B(x, y, P.cobalt));
      if (b === 1) ([[20, 18], [21, 20], [20, 22]] as const).forEach(([x, y]) => a.B(x, y, P.cobalt));
    };
    return frame({
      front: HAND.mouth,
      brow: "strict",
      eye: b < 2 ? "line" : "dot",
      mouth: "none",
      blush: true,
      dx: [1, -1, 0, 0][b],
      zoom: [1.7, 1.4, 1.15, 1][b],
      k: 0.4,
      za: [12, 19],
      draw: combine(whistle(11, 20), waves),
      label: "삑!",
    });
  },
};

/* ───────── 선글라스 (잔상 슬라이드) ───────── */
const SLIDE: Record<number, readonly [number, readonly number[], number]> = {
  14: [2, [0], -8], 15: [4, [2, 0], -8], 16: [5, [4, 2], -6], 17: [6, [5, 4], -3],
  24: [3, [6], 8], 25: [-1, [3, 6], 8], 26: [-4, [-1, 3], 6], 27: [-6, [-4, -1], 3],
  34: [-3, [-6], -8], 35: [1, [-3, -6], -8], 36: [4, [1, -3], -6], 37: [6, [4, 1], -3],
};
const cool: SceneDef = {
  name: "선글라스",
  moment: "연속 달성",
  length: 38,
  holdFrom: 18,
  frame: (t) => {
    if (t < 4) return frame({ dy: bob(t) });
    if (t < 8) return pocket(t, 4);
    if (t < 10) return frame({ front: HAND.lift, brow: "twitch", draw: sunglassesInHand });
    if (t < 12) return frame({ front: HAND.face, brow: "twitch", draw: sunglasses(t === 10 ? -1 : 0) });
    if (t < 14) return frame({ sy: 0.86, sx: 1.08, brow: "twitch", draw: sunglasses() });
    const slide = SLIDE[t];
    if (slide) {
      const [dx, ghosts, rot] = slide;
      return frame({ dx, gy: 0, ghosts, rot, brow: "twitch", draw: sunglasses() });
    }
    return frame({
      dx: t < 24 ? 6 : -6,
      dy: bob(t),
      brow: t % 6 < 3 ? "happy" : "twitch",
      draw: combine(sunglasses(), lensGlint(t % 8)),
      world: sparkles(t),
      label: "연속 달성",
    });
  },
};

/* ───────── 반창고 (화면에 탁 + 시계추 흔들림) ───────── */
const bandageScene: SceneDef = {
  name: "반창고",
  moment: "아파요 선택",
  length: 30,
  holdFrom: 14,
  frame: (t) => {
    const sad = { brow: "worry", mouth: "wavy" } as const;
    if (t < 4) return frame({ ...sad, rot: [-3, 0, 3, 0][t], draw: sweatDrop(t), label: "아파요?" });
    if (t < 8) return pocket(t, 4, sad);
    if (t < 10) return frame({ ...sad, front: HAND.lift, draw: bandage(13, 12) });
    if (t === 10) return frame({ ...sad, front: HAND.lift, rot: -10, sy: 0.9, draw: bandage(13, 12) });
    if (t < 14)
      return frame({ ...sad, front: HAND.face, rot: [6, 3, 0][t - 11], shake: ([[2, 1], [-1, 0], [0, 0]] as const)[t - 11], world: screenBandage, label: "탁!" });
    return frame({ ...sad, rot: [-5, -3, 0, 3, 5, 3, 0, -3][t % 8], eye: t % 12 === 0 ? "blink" : "dot", draw: sweatDrop(t), world: screenBandage });
  },
};

/* ───────── 알람시계 (기대서 졸기) ───────── */
const alarm: SceneDef = {
  name: "알람시계",
  moment: "좀 있다 할게요",
  length: 28,
  holdFrom: 16,
  frame: (t) => {
    if (t < 4) return frame({ mouth: "hmm", dy: bob(t), label: "좀 있다 한다고?" });
    if (t < 8) return pocket(t, 4, { mouth: "hmm" });
    if (t < 10) return frame({ front: HAND.lift, mouth: "hmm", brow: "strict", draw: alarmClock(16, 10) });
    const floorClock = alarmClock(20, 26, 0, "U", Math.floor(t / 3));
    if (t < 12) return frame({ mouth: "hmm", eye: t === 11 ? "blink" : "dot", under: floorClock });
    if (t < 16) return frame({ rot: [5, 10, 15, 18][t - 12], eye: "line", brow: "sleepy", mouth: "o", under: floorClock });
    return frame({ rot: 18, sy: t % 4 < 2 ? 1 : 1.03, eye: "line", brow: "sleepy", mouth: "o", under: floorClock, world: zzz(t), label: "기다리는 중" });
  },
};

export const SCENES: Record<ChekiScene, SceneDef> = {
  idle,
  suspicious,
  redCard: redCardScene,
  check,
  whistle: whistleScene,
  cool,
  bandage: bandageScene,
  alarm,
};
