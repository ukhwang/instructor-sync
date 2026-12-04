/**
 * 체키 렌더 엔진 — React·DOM 의존 없음 (순수 함수).
 *
 * 1) buildLayers(state): 프레임 상태를 3개 픽셀 레이어로 그린다.
 *    - ch: 캐릭터(+손에 든 소품). 회전·축척·잔상이 적용된다.
 *    - u : 바닥 월드 (그림자, 체크 자국, 바닥 시계)
 *    - o : 화면 앞 월드 (반짝이, 반창고, 경고 표시)
 * 2) renderFrame(state, layers, imageData, scale): 출력 픽셀마다 역변환으로 원본을 찾아 찍는다.
 *    광각(줌+어안), 흔들림, 회전, 축척, 잔상, 번쩍임을 모두 여기서 처리한다.
 */
import { ARM_DOWN, ARM_UP, BLUSH, BROWS, CHAR_H, CHAR_W, EYES, HAND, MOUTHS, MOUTH_OPEN_FILL, PALETTE as P, POCKET_LINE } from "./sprite";
import type { DrawApi, FrameState, Hex, LayerKey, Point } from "./types";

/** 스테이지 = 캐릭터 그리드 + 사방 여백 (점프·소품·효과용) */
export const STAGE_W = 32;
export const STAGE_H = 44;
const OX = 4;
const OY = 4;

type Layer = (Hex | null)[];
export interface Layers {
  ch: Layer;
  u: Layer;
  o: Layer;
}

const N4: readonly Point[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const inStage = (x: number, y: number) => x >= 0 && x < STAGE_W && y >= 0 && y < STAGE_H;

export function buildLayers(s: FrameState): Layers {
  const size = STAGE_W * STAGE_H;
  const ch: Layer = new Array<Hex | null>(size).fill(null);
  const u: Layer = new Array<Hex | null>(size).fill(null);
  const o: Layer = new Array<Hex | null>(size).fill(null);
  const put = (layer: Layer, x: number, y: number, c: Hex) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (inStage(rx, ry)) layer[ry * STAGE_W + rx] = c;
  };

  const B = (x: number, y: number, c: Hex) => put(ch, x + OX + s.dx, y + OY + s.dy, c);
  const U = (x: number, y: number, c: Hex) => put(u, x + OX, y + OY, c);
  const Wo = (x: number, y: number, c: Hex) => put(o, x + OX, y + OY, c);
  const F = (pts: readonly Point[], c: Hex, dy = 0) => pts.forEach(([x, y]) => B(x, y + dy, c));
  const writers: Record<LayerKey, (x: number, y: number, c: Hex) => void> = { B, U, Wo };

  // 몸통
  for (let y = 2; y <= 7; y++) for (let x = 5; x <= 18; x++) if (!(y === 2 && (x === 5 || x === 18))) B(x, y, P.eraser);
  for (let x = 5; x <= 18; x++) B(x, 8, P.band);
  for (let y = 9; y <= 23; y++) for (let x = 5; x <= 18; x++) B(x, y, x >= 17 ? P.bodyShade : P.body);
  for (let r = 0; r <= 6; r++) for (let x = 5 + r; x <= 18 - r; x++) B(x, 24 + r, r >= 5 ? P.lead : x >= 16 - r ? P.woodShade : P.wood);

  // 팔 (오른손이 따로 나와 있으면 오른팔 숨김)
  const arm = s.up ? ARM_UP : ARM_DOWN;
  arm.forEach(([x, y]) => B(x, y, P.body));
  if (!s.front) arm.forEach(([x, y]) => B(CHAR_W - 1 - x, y, P.body));

  // 실루엣 외곽선 (4방향)
  const edge: Point[] = [];
  for (let y = 0; y < STAGE_H; y++) {
    for (let x = 0; x < STAGE_W; x++) {
      if (ch[y * STAGE_W + x]) continue;
      if (N4.some(([a, b]) => inStage(x + a, y + b) && ch[(y + b) * STAGE_W + (x + a)])) edge.push([x, y]);
    }
  }
  edge.forEach(([x, y]) => put(ch, x, y, P.outline));

  // 얼굴
  BROWS[s.brow].forEach((pts) => {
    pts.forEach(([x, y]) => {
      if (!pts.some(([a, b]) => a === x && b === y + 1)) B(x, y + 1, P.browShade);
    });
    F(pts, P.brow);
  });
  F(EYES[s.eye], P.outline);
  F(MOUTHS[s.mouth], P.outline);
  if (s.mouth === "open") F(MOUTH_OPEN_FILL, P.blush);
  if (s.blush) F(BLUSH, P.blush);
  F(POCKET_LINE, P.pocket);

  const api: DrawApi = {
    B,
    U,
    Wo,
    F,
    ring: (x0, y0, w, h, c, dy = 0) => {
      for (let x = x0; x < x0 + w; x++)
        for (let y = y0; y < y0 + h; y++) if (x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1) B(x, y + dy, c);
    },
    blob: (pts, c, layer = "B") => {
      const write = writers[layer];
      pts.forEach(([x, y]) =>
        N4.forEach(([a, b]) => {
          if (!pts.some(([p, q]) => p === x + a && q === y + b)) write(x + a, y + b, P.outline);
        }),
      );
      pts.forEach(([x, y]) => write(x, y, c));
    },
  };

  s.draw?.(api);
  if (s.front) {
    api.blob(s.front, P.body);
    if (s.front === HAND.pocket) F([[14, 22], [15, 22]], P.pocket); // 손이 주머니 안으로 들어간 것처럼
  }
  s.world?.(api);

  // 그림자 (공중에 뜨면 작아짐)
  const gy = s.gy ?? 0;
  const lift = Math.max(0, gy - s.dy);
  ([[33, 4 - lift], [32, 2 - lift], [34, 2 - lift]] as const).forEach(([y, h]) => {
    for (let x = 12 - h; x <= 11 + h; x++) U(x + s.dx, y + gy, P.shadow);
  });
  s.under?.(api);

  return { ch, u, o };
}

const rgbCache = new Map<string, readonly [number, number, number]>();
const toRgb = (hex: Hex) => {
  let v = rgbCache.get(hex);
  if (!v) {
    v = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)] as const;
    rgbCache.set(hex, v);
  }
  return v;
};

/** 출력 크기 = 스테이지 × scale. 정수 scale 만 쓴다. */
export const outputSize = (scale: number) => ({ width: STAGE_W * scale, height: STAGE_H * scale });

/** background 가 null 이면 배경을 투명하게 둔다 (번쩍임 프레임만 색을 칠함). */
export function renderFrame(s: FrameState, layers: Layers, out: ImageData, scale: number, background: Hex | null = null): void {
  const { ch, u, o } = layers;
  const OW = out.width;
  const OH = out.height;
  const d = out.data;
  const [zax, zay] = s.za ?? [11.5, 17.5];
  const fx = zax + OX + s.dx;
  const fy = zay + OY + s.dy;
  const p = Math.min(1, Math.max(0, (s.zoom - 1) / 1.4));
  const ax = fx * scale + (OW / 2 - fx * scale) * p;
  const ay = fy * scale + (OH / 2 - fy * scale) * p;
  const bgHex = s.flash ?? background;
  const bg = bgHex ? toRgb(bgHex) : null;
  const ghostRgb = toRgb(P.ghost);
  const [shx, shy] = s.shake ?? [0, 0];
  const pvx = 11.5 + OX + s.dx; // 회전·축척 기준점 = 연필심 끝
  const pvy = 31 + OY + s.dy;
  const rad = ((s.rot ?? 0) * Math.PI) / 180;
  const cr = Math.cos(rad);
  const sr = Math.sin(rad);
  let scx = s.sx ?? 1;
  if (Math.abs(scx) < 0.08) scx = scx < 0 ? -0.08 : 0.08;
  const scy = s.sy ?? 1;

  for (let oy = 0; oy < OH; oy++) {
    for (let ox = 0; ox < OW; ox++) {
      const ddx = (ox + 0.5 - ax) / scale;
      const ddy = (oy + 0.5 - ay) / scale;
      const r2 = Math.min((ddx * ddx + ddy * ddy) / 144, 1.5);
      const f = 1 - s.k + s.k * r2; // 어안: 가운데일수록 더 크게
      const wx = fx + (ddx / s.zoom) * f - shx;
      const wy = fy + (ddy / s.zoom) * f - shy;
      const ix = Math.floor(wx);
      const iy = Math.floor(wy);

      let c: Hex | null = inStage(ix, iy) ? o[iy * STAGE_W + ix] : null;
      let ghost = false;
      if (!c) {
        const vx = wx - pvx;
        const vy = wy - pvy;
        const rx = (vx * cr + vy * sr) / scx;
        const ry = (-vx * sr + vy * cr) / scy;
        const qx = Math.floor(pvx + rx);
        const qy = Math.floor(pvy + ry);
        if (inStage(qx, qy)) c = ch[qy * STAGE_W + qx];
        if (!c && s.ghosts) {
          for (const gd of s.ghosts) {
            const gx = Math.floor(pvx + rx + (s.dx - gd));
            if (inStage(gx, qy) && ch[qy * STAGE_W + gx]) {
              ghost = true;
              break;
            }
          }
        }
      }
      if (!c && !ghost && inStage(ix, iy)) c = u[iy * STAGE_W + ix];

      const rgb = ghost ? ghostRgb : c ? toRgb(c) : bg;
      const i = (oy * OW + ox) * 4;
      if (!rgb) {
        d[i + 3] = 0;
        continue;
      }
      d[i] = rgb[0];
      d[i + 1] = rgb[1];
      d[i + 2] = rgb[2];
      d[i + 3] = 255;
    }
  }
}

export { CHAR_H, CHAR_W };
