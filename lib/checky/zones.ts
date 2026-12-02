/**
 * 체키가 머물 수 있는 '안전 구역' 계산 — 순수 함수만 둔다(DOM 측정은 CheckyBuddy 가 해서 넘긴다).
 *
 * - 하단 좌·우 모서리: 하단 탭바·고정 버튼 바(floorY) 위, safe-area 안쪽.
 * - 헤더 옆: 헤더 바로 아래 오른쪽.
 * - 카드 사이 틈: 카드 열 옆 여백(gutter)이 체키보다 넓을 때만, 두 카드 사이 높이에 둔다.
 * 버튼·입력창·시트·토스트 같은 장애물과 겹치는 구역은 고르지 않는다.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type ZoneKind = "corner-left" | "corner-right" | "header" | "gutter";

export interface Zone {
  readonly id: string;
  readonly kind: ZoneKind;
  /** 체키 상자의 왼쪽 위 좌표(px, 뷰포트 기준). */
  readonly x: number;
  readonly y: number;
  /** 1 = 오른쪽을 봄, -1 = 왼쪽을 봄 */
  readonly facing: 1 | -1;
}

export interface LayoutSnapshot {
  readonly width: number;
  readonly height: number;
  readonly safeTop: number;
  readonly safeBottom: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  /** 하단에 붙은 탭바·버튼 바의 윗선. 없으면 height. */
  readonly floorY: number;
  readonly header: Rect | null;
  readonly cards: readonly Rect[];
}

export const ZONE_MARGIN = 12;
/** 장애물과 이만큼(px)은 떨어져 있어야 '겹치지 않음'으로 본다. */
export const OBSTACLE_PAD = 6;

export function intersects(a: Rect, b: Rect, pad = 0): boolean {
  return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
}

export function zoneRect(zone: Pick<Zone, "x" | "y">, size: number): Rect {
  return { x: zone.x, y: zone.y, w: size, h: size };
}

function insideViewport(rect: Rect, layout: LayoutSnapshot): boolean {
  return (
    rect.x >= layout.safeLeft &&
    rect.y >= layout.safeTop &&
    rect.x + rect.w <= layout.width - layout.safeRight &&
    rect.y + rect.h <= layout.height - layout.safeBottom
  );
}

export function buildZones(
  layout: LayoutSnapshot,
  size: number,
  kinds: readonly ZoneKind[],
  margin = ZONE_MARGIN,
): Zone[] {
  const zones: Zone[] = [];
  const floor = Math.min(layout.floorY, layout.height - layout.safeBottom);
  const bottomY = floor - size - margin;
  const leftX = layout.safeLeft + margin;
  const rightX = layout.width - layout.safeRight - size - margin;

  if (kinds.includes("corner-left")) zones.push({ id: "corner-left", kind: "corner-left", x: leftX, y: bottomY, facing: 1 });
  if (kinds.includes("corner-right")) zones.push({ id: "corner-right", kind: "corner-right", x: rightX, y: bottomY, facing: -1 });

  if (kinds.includes("header") && layout.header) {
    const header = layout.header;
    zones.push({ id: "header", kind: "header", x: rightX, y: header.y + header.h + margin / 2, facing: -1 });
  }

  if (kinds.includes("gutter") && layout.cards.length > 1) {
    const cards = [...layout.cards].sort((a, b) => a.y - b.y);
    for (let i = 0; i < cards.length - 1; i += 1) {
      const upper = cards[i];
      const lower = cards[i + 1];
      const gapTop = upper.y + upper.h;
      const gapBottom = lower.y;
      if (gapBottom - gapTop < 4) continue;
      const columnRight = Math.max(upper.x + upper.w, lower.x + lower.w);
      const columnLeft = Math.min(upper.x, lower.x);
      const y = (gapTop + gapBottom) / 2 - size / 2;
      if (layout.width - layout.safeRight - columnRight >= size + margin * 2) {
        zones.push({ id: `gutter-r-${i}`, kind: "gutter", x: columnRight + margin, y, facing: -1 });
      } else if (columnLeft - layout.safeLeft >= size + margin * 2) {
        zones.push({ id: `gutter-l-${i}`, kind: "gutter", x: columnLeft - margin - size, y, facing: 1 });
      }
    }
  }

  return zones.filter((zone) => insideViewport(zoneRect(zone, size), layout) && zone.y + size <= floor);
}

export function isZoneClear(zone: Pick<Zone, "x" | "y">, size: number, obstacles: readonly Rect[], pad = OBSTACLE_PAD): boolean {
  const rect = zoneRect(zone, size);
  return obstacles.every((obstacle) => !intersects(rect, obstacle, pad));
}

/**
 * 장애물과 겹치지 않는 구역 중 하나를 고른다. 지금 있는 구역은 되도록 피한다.
 * 비어 있는 구역이 하나도 없으면 null — 호출부는 체키를 숨긴다.
 */
export function chooseZone(
  zones: readonly Zone[],
  size: number,
  obstacles: readonly Rect[],
  rand: () => number,
  currentId?: string | null,
  prefer?: ZoneKind,
): Zone | null {
  const clear = zones.filter((zone) => isZoneClear(zone, size, obstacles));
  if (clear.length === 0) return null;
  if (prefer) {
    const preferred = clear.find((zone) => zone.kind === prefer && zone.id !== currentId);
    if (preferred) return preferred;
  }
  const others = clear.filter((zone) => zone.id !== currentId);
  const pool = others.length > 0 ? others : clear;
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, rand()) * pool.length))];
}

/**
 * 이동 경로. 화면 가운데(내용 위)를 가로지르지 않도록 높이가 크게 다르면
 * 가까운 옆 가장자리를 타고 오르내린다.
 */
export function planPath(from: Point, to: Point, layout: LayoutSnapshot, size: number, margin = ZONE_MARGIN): Point[] {
  if (Math.abs(to.y - from.y) <= size) return [from, to];
  const middle = (from.x + to.x) / 2 + size / 2;
  const edgeX = middle > layout.width / 2 ? layout.width - layout.safeRight - size - margin : layout.safeLeft + margin;
  const points: Point[] = [from];
  if (Math.abs(from.x - edgeX) > 1) points.push({ x: edgeX, y: from.y });
  points.push({ x: edgeX, y: to.y });
  if (Math.abs(to.x - edgeX) > 1) points.push(to);
  return points;
}

export function pathLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

/** 경로의 각 지점이 전체 시간 중 언제(0~1) 도착하는지. 걷는 속도를 일정하게 맞춘다. */
export function pathTimes(points: readonly Point[]): number[] {
  const total = pathLength(points);
  if (total === 0) return points.map((_, index) => (points.length === 1 ? 0 : index / (points.length - 1)));
  const times = [0];
  let run = 0;
  for (let i = 1; i < points.length; i += 1) {
    run += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    times.push(run / total);
  }
  return times;
}

export const WALK_SPEED_PX_PER_S = 96;

export function walkSeconds(points: readonly Point[], speed = WALK_SPEED_PX_PER_S): number {
  return Math.min(6, Math.max(1.2, pathLength(points) / speed));
}

export function facingFor(from: Point, to: Point, fallback: 1 | -1): 1 | -1 {
  if (Math.abs(to.x - from.x) < 2) return fallback;
  return to.x > from.x ? 1 : -1;
}
