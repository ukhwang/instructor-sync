/**
 * 플로팅 체키의 충돌 회피 계산 — 화면 없이 좌표만 계산한다.
 *
 * 체키는 화면 모서리(우하단·좌하단)에 붙어 있는데, 그 자리에 텍스트나 버튼이 있으면
 * 버튼을 가려 탭을 방해하거나 글자를 읽기 어렵게 만든다.
 * 그래서 지금 서 있으려는 자리(anchor)와 겹치는 요소(obstacles)가 있으면
 * 화면 경계 안에서 **가장 가까운 빈 여백**을 찾아 그만큼만 비켜난다.
 *
 * 화면(FloatingCheki)은 이 결과(offset)를 `transform: translate3d()` 하나로 적용한다.
 * DOM 측정은 호출부가 마운트·리사이즈·스크롤 종료 때 한 번만 하고, 이 모듈은
 * 이미 재어 둔 사각형만 받는다 (매 프레임 getBoundingClientRect 금지).
 */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface AvoidOptions {
  /** 요소와 체키 사이 최소 여백(px) */
  gap?: number;
  /** 후보 좌표 간격(px). 8px 격자면 픽셀 캐릭터가 어중간하게 걸치지 않는다 */
  step?: number;
  /** 이 거리까지만 비켜난다. 더 멀리 갈 바에는 제자리를 지킨다 */
  maxDistance?: number;
}

export const AVOID_GAP_PX = 6;
export const AVOID_STEP_PX = 8;
export const AVOID_MAX_DISTANCE_PX = 384;

/** 두 사각형이 (gap 만큼 여유를 두고) 겹치는지 */
export function rectsOverlap(a: Rect, b: Rect, gap = 0): boolean {
  return a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
}

/** 사각형을 화면 안으로 밀어 넣는다 (체키가 화면 밖으로 나가지 않게) */
export function clampRect(rect: Rect, bounds: Size): Rect {
  const width = rect.right - rect.left;
  const height = rect.bottom - rect.top;
  const left = Math.min(Math.max(0, rect.left), Math.max(0, bounds.width - width));
  const top = Math.min(Math.max(0, rect.top), Math.max(0, bounds.height - height));
  return { left, top, right: left + width, bottom: top + height };
}

export function moveRect(rect: Rect, dx: number, dy: number): Rect {
  return {
    left: rect.left + dx,
    top: rect.top + dy,
    right: rect.right + dx,
    bottom: rect.bottom + dy,
  };
}

/** 화면 안에 완전히 들어가는지 */
export function isInsideBounds(rect: Rect, bounds: Size): boolean {
  return rect.left >= 0 && rect.top >= 0 && rect.right <= bounds.width && rect.bottom <= bounds.height;
}

export function overlapsAny(rect: Rect, obstacles: readonly Rect[], gap = 0): boolean {
  for (const obstacle of obstacles) if (rectsOverlap(rect, obstacle, gap)) return true;
  return false;
}

/**
 * 오프셋 후보를 (0,0)에서 가까운 순으로 미리 만들어 둔다.
 * - 위로 비키는 쪽(dy<0)을 먼저 본다: 아래 모서리 자리를 지키면서 버튼만 피한다.
 * - 같은 거리면 왼쪽(모바일 폭 가운데 쪽)을 먼저 본다.
 * 순수 계산이라 한 번 만들어 재사용한다.
 */
const offsetCache = new Map<number, Array<readonly [number, number]>>();
function candidateOffsets(maxRadius: number): Array<readonly [number, number]> {
  const cached = offsetCache.get(maxRadius);
  if (cached) return cached;
  const offsets: Array<readonly [number, number]> = [];
  for (let dx = -maxRadius; dx <= maxRadius; dx += 1) {
    for (let dy = -maxRadius; dy <= maxRadius; dy += 1) {
      if (dx === 0 && dy === 0) continue;
      if (dx * dx + dy * dy > maxRadius * maxRadius) continue;
      offsets.push([dx, dy]);
    }
  }
  offsets.sort((a, b) => {
    const [adx, ady] = a;
    const [bdx, bdy] = b;
    const distance = adx * adx + ady * ady - (bdx * bdx + bdy * bdy);
    if (distance !== 0) return distance;
    const upward = Number(bdy < 0) - Number(ady < 0);
    if (upward !== 0) return upward;
    return adx - bdx;
  });
  offsetCache.set(maxRadius, offsets);
  return offsets;
}

export interface AvoidResult {
  /** 최종 좌상단 좌표 */
  x: number;
  y: number;
  /** 처음 자리에서 움직인 거리(px) */
  distance: number;
  /** 비켜났는지 */
  moved: boolean;
}

/**
 * anchor 자리에서 가장 가까운 빈 자리를 찾는다.
 * 겹치는 요소가 없으면 anchor 그대로 돌려준다.
 */
export function findFreeSpot(
  anchor: Rect,
  obstacles: readonly Rect[],
  bounds: Size,
  options: AvoidOptions = {},
): AvoidResult {
  const gap = options.gap ?? AVOID_GAP_PX;
  const step = Math.max(1, Math.round(options.step ?? AVOID_STEP_PX));
  const maxDistance = options.maxDistance ?? AVOID_MAX_DISTANCE_PX;

  const start = clampRect(anchor, bounds);
  if (!overlapsAny(start, obstacles, gap)) {
    return { x: start.left, y: start.top, distance: 0, moved: false };
  }

  // 화면 가운데를 기준으로 안쪽 방향 — 왼쪽 모서리면 오른쪽(+1), 오른쪽 모서리면 왼쪽(-1)
  const anchorCenter = (start.left + start.right) / 2;
  const inwardDx: -1 | 1 = anchorCenter < bounds.width / 2 ? 1 : -1;

  // 8px 격자 위에서 가까운 순서로 넓혀 간다. r 은 "몇 칸"이고, 실제 거리는 r*step.
  const maxRadius = Math.floor(maxDistance / step);
  for (const [col, row] of candidateOffsets(maxRadius)) {
    // 같은 거리의 후보는 화면 안쪽으로 가는 쪽을 먼저 (모서리를 조금만 깨게)
    if (col * inwardDx < 0) continue;
    const candidate = moveRect(start, col * step, row * step);
    if (!isInsideBounds(candidate, bounds)) continue;
    if (overlapsAny(candidate, obstacles, gap)) continue;
    return {
      x: candidate.left,
      y: candidate.top,
      distance: Math.hypot(col * step, row * step),
      moved: true,
    };
  }

  // 위 필터로 못 찾으면 방향을 가리지 않고 한 번 더 찾는다.
  for (const [col, row] of candidateOffsets(maxRadius)) {
    const candidate = moveRect(start, col * step, row * step);
    if (!isInsideBounds(candidate, bounds)) continue;
    if (overlapsAny(candidate, obstacles, gap)) continue;
    return {
      x: candidate.left,
      y: candidate.top,
      distance: Math.hypot(col * step, row * step),
      moved: true,
    };
  }

  // 비켜날 곳이 없으면 제자리(경계 안)에 둔다 — 화면 밖으로 내보내지 않는다.
  return { x: start.left, y: start.top, distance: 0, moved: false };
}

/** anchor → 빈 자리 오프셋만 필요할 때 */
export function avoidOffset(
  anchor: Rect,
  obstacles: readonly Rect[],
  bounds: Size,
  options: AvoidOptions = {},
): { x: number; y: number; distance: number; moved: boolean } {
  const spot = findFreeSpot(anchor, obstacles, bounds, options);
  return { x: spot.x - anchor.left, y: spot.y - anchor.top, distance: spot.distance, moved: spot.moved };
}
