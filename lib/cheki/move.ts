/**
 * 이동 모션 계산 — 회피·배회로 체키가 화면에서 자리를 옮길 때 "어느 쪽으로 얼마나" 갔는지만 본다.
 *
 * 지금은 이동 자체가 연출이다 (장면은 앱 이벤트로만 바뀐다, `triggers.ts`).
 * 나중에 "올라가거나 내려갈 때 당황한 표정" 같은 이동 표정을 붙일 때는
 * `FloatingCheki` 의 `onRelocate` 로 이 결과를 받아 `sceneForMove()` 로 장면을 고르면 된다.
 * 이 파일은 좌표만 계산하고 React·화면을 모른다.
 */

/** 이동 방향. up = 화면 위로, down = 화면 아래로, side = 좌우 */
export type ChekiMoveDirection = "up" | "down" | "side";

/** 모서리 자리에서 비켜난 거리(px). `lib/cheki/avoid.ts` 의 avoidOffset 결과와 같은 모양 */
export interface ChekiOffset {
  x: number;
  y: number;
}

export interface ChekiMove {
  direction: ChekiMoveDirection;
  /** 실제 이동량(px). 위·왼쪽이 음수 */
  dx: number;
  dy: number;
  /** 이동 거리(px, 항상 0 이상) */
  distance: number;
}

/** 이보다 작게 움직이면 같은 자리로 본다 — 회피 격자 한 칸(8px) 미만은 흔들림으로 친다 */
export const MOVE_MIN_PX = 8;

/**
 * 이전 오프셋 → 다음 오프셋. 움직임이 `minPx` 미만이면 null (표정을 바꿀 만한 이동이 아니다).
 * 위아래로 더 크게 움직였으면 up/down, 아니면 side — 비스듬히 비켜날 때 위아래 표정이 이긴다.
 */
export function classifyMove(prev: ChekiOffset, next: ChekiOffset, minPx = MOVE_MIN_PX): ChekiMove | null {
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  if (Math.abs(dx) < minPx && Math.abs(dy) < minPx) return null;
  const direction: ChekiMoveDirection = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? "up" : "down") : "side";
  return { direction, dx, dy, distance: Math.hypot(dx, dy) };
}
