/**
 * 체키 브랜드 심볼 (A안) — 코발트 뱃지 + 도트 체키 풀바디.
 *
 * 엔진(lib/cheki/engine.ts)이 실제로 그리는 픽셀을 그대로 꺼내 SVG 경로로 바꾼다.
 * 이미지 파일을 축소·확대하지 않고, 뱃지 크기마다 **도트 1개 = CSS 1px** 로 그리므로
 * 사이드바 36px 이든 파비콘 512px 이든 윤곽이 뭉개지지 않는다.
 * (화면 배율이 2x·3x 인 기기에서는 도트가 2·3px 로 정확히 늘어난다.)
 * 캐릭터 원본: 기본(idle) 상태의 정면 풀바디, 바닥 그림자·효과는 뺀다.
 */
import { buildLayers } from "./engine";
import type { FrameState, Hex } from "./types";

export const CHEKI_BRAND = {
  cobalt: "#2563EB",
  ink: "#1D1D1D",
} as const;

/** 뱃지의 기준 격자 (모서리 비율 계산용). 캐릭터 22×31 이 위 4 · 아래 9 여백으로 들어간다. */
export const CHEKI_MARK_VIEW = 44;
/** 모서리 반지름 (44 기준 ≈ 27%, iOS 스쿼클에 가깝게) */
export const CHEKI_MARK_RADIUS = 12;

/** 로고로 쓰는 체키 상태 — 눈 뜨고 단정하게 서 있는 기본 자세 */
const LOGO_STATE: FrameState = {
  dx: 0,
  dy: 0,
  brow: "base",
  eye: "dot",
  mouth: "smirk",
  front: null,
  zoom: 1,
  k: 0,
};

export interface ChekiPixelRun {
  /** 캐릭터 좌상단 기준 좌표 */
  x: number;
  y: number;
  width: number;
  height: number;
  color: Hex;
}

export interface ChekiMarkPath {
  color: Hex;
  /** 같은 색 사각형들을 한 path 로 합친 d */
  d: string;
}

export interface ChekiMark {
  /** 캐릭터 폭·높이 (도트 수) */
  width: number;
  height: number;
  /** 캐릭터 좌상단 기준 픽셀 — 아이콘 파일 생성용 */
  runs: ChekiPixelRun[];
}

export interface ChekiBadge {
  /** 뱃지 한 변 (CSS px = 도트 px) */
  size: number;
  /** 모서리 반지름 (px) */
  radius: number;
  /** 캐릭터 경로 — 색깔별로 묶여 있다 */
  paths: ChekiMarkPath[];
}

let cachedMark: ChekiMark | null = null;

/** 엔진이 그린 기본 체키에서 바닥 그림자를 뺀 캐릭터 픽셀 (좌상단이 0,0) */
export function chekiMark(): ChekiMark {
  if (cachedMark) return cachedMark;

  const { ch } = buildLayers(LOGO_STATE);
  const stageW = 32;
  const stageH = 44;
  const cells = ch as (Hex | null)[];

  let minX = stageW;
  let minY = stageH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < stageH; y++) {
    for (let x = 0; x < stageW; x++) {
      if (!cells[y * stageW + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const runs: ChekiPixelRun[] = [];
  for (let y = minY; y <= maxY; y++) {
    let x = minX;
    while (x <= maxX) {
      const color = cells[y * stageW + x];
      if (!color) {
        x++;
        continue;
      }
      let end = x;
      while (end + 1 <= maxX && cells[y * stageW + end + 1] === color) end++;
      runs.push({ x: x - minX, y: y - minY, width: end - x + 1, height: 1, color });
      x = end + 1;
    }
  }

  cachedMark = { width: maxX - minX + 1, height: maxY - minY + 1, runs };
  return cachedMark;
}

const badgeCache = new Map<number, ChekiBadge>();

/**
 * 뱃지 한 변이 size 인 심볼.
 * 도트는 항상 정수배(기본 1)로만 커지고, 남는 여백은 위 30% · 아래 70% 로 나눈다
 * (연필심이 뾰족해 시선이 아래로 쏠리므로 위를 덜 비운다).
 */
export function chekiBadge(size: number): ChekiBadge {
  const cached = badgeCache.get(size);
  if (cached) return cached;

  const mark = chekiMark();
  const scale = Math.max(1, Math.floor((size - 8) / mark.height));
  const drawW = mark.width * scale;
  const drawH = mark.height * scale;
  const offsetX = Math.round((size - drawW) / 2);
  const offsetY = Math.max(0, Math.min(size - drawH, Math.round((size - drawH) * 0.3)));

  const byColor = new Map<Hex, string[]>();
  for (const run of mark.runs) {
    const d = byColor.get(run.color) ?? [];
    const x = offsetX + run.x * scale;
    const y = offsetY + run.y * scale;
    const w = run.width * scale;
    const h = run.height * scale;
    d.push(`M${x} ${y}h${w}v${h}h-${w}z`);
    byColor.set(run.color, d);
  }

  const badge: ChekiBadge = {
    size,
    radius: Math.round((size * CHEKI_MARK_RADIUS) / CHEKI_MARK_VIEW),
    paths: [...byColor].map(([color, d]) => ({ color, d: d.join("") })),
  };
  badgeCache.set(size, badge);
  return badge;
}
