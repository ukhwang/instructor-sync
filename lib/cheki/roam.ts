/**
 * 모서리 배회(Edge-Peek Roaming) 상태 머신 — 화면 없이 계산만 한다.
 *
 * 우하단에서 뿅 나타나 → 잠깐 머물다 → 오른쪽 밖으로 사라지 → (안 보이는 동안) 왼쪽으로 옮겨
 * 좌하단에서 다시 뿅 → … 왕복 ROAM_MAX_VISITS 번 등장한 뒤 우하단에서 멈춘다.
 * '무한 반복 없음'(lib/motion.ts) 규칙에 맞춰 등장 횟수를 세어 끝낸다.
 * 화면(FloatingCheki)은 이 결과대로 transform·opacity 만 바꾼다.
 */

export const ROAM_TIMING = {
  /** 등장: 0.35s 스프링 팝 */
  enterMs: 350,
  /** 머무름: 약 4.5초 (이 동안 7fps 재생) */
  restMs: 4500,
  /** 퇴장: 0.3s ease-in */
  exitMs: 300,
  /** 숨김 이동: 1.5초 (이 동안 재생 루프 정지) */
  hiddenMs: 1500,
} as const;

/** 등장 애니메이션 곡선 — 살짝 튀었다 자리 잡는 스프링 */
export const ROAM_ENTER_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/** 화면 밖 거리(px). 64px 폭 + 여백 24px — 정수배(2배) 캐릭터가 완전히 가려진다 */
export const ROAM_OFFSET_PX = 88;

/** 등장 횟수. 우(1) → 좌(2) → 우(3) 로, 왕복 2번 뒤 우하단 정착 */
export const ROAM_MAX_VISITS = 3;

export type RoamSide = "right" | "left";
export type RoamPhase = "hidden" | "enter" | "rest" | "exit";

export interface RoamState {
  /** 지금(또는 숨김 이동 뒤) 서 있는 코너 */
  side: RoamSide;
  phase: RoamPhase;
  /** 지금까지 등장한 횟수 */
  visits: number;
}

export const INITIAL_ROAM: RoamState = { side: "right", phase: "hidden", visits: 0 };

/** 숨김 이동 때 다음 코너. 마지막 등장은 항상 우하단이 되게 한다 */
export function nextSideAfterHide(visits: number, side: RoamSide): RoamSide {
  if (visits + 1 >= ROAM_MAX_VISITS) return "right";
  return side === "right" ? "left" : "right";
}

/** 배회를 마치고 한 자리에 멈췄는지 */
export function isSettled(state: RoamState): boolean {
  return state.phase === "rest" && state.visits >= ROAM_MAX_VISITS;
}

/** 정해진 시간이 지났을 때 다음 상태. null 이면 그대로 멈춘다(정착) */
export function advance(state: RoamState): RoamState | null {
  switch (state.phase) {
    case "enter":
      return { ...state, phase: "rest" };
    case "rest":
      return isSettled(state) ? null : { ...state, phase: "exit" };
    case "exit":
      return { side: nextSideAfterHide(state.visits, state.side), phase: "hidden", visits: state.visits };
    case "hidden":
      // 아직 한 번도 등장하지 않았으면(마운트 직후) 등장 신호를 따로 기다린다
      return state.visits === 0 ? null : { ...state, phase: "enter", visits: state.visits + 1 };
  }
}

/** 마운트 직후 첫 등장 */
export function appear(state: RoamState): RoamState | null {
  if (state.visits > 0 || state.phase !== "hidden") return null;
  return { side: "right", phase: "enter", visits: 1 };
}

/**
 * 앱 이벤트(playId 증가)로 장면을 틀어야 할 때.
 * 숨김·퇴장 상태였으면 지금 코너에서 바로 다시 나타나고, 머무는 중이면 그 자리에서 재생한다.
 */
export function interrupt(state: RoamState): RoamState | null {
  if (state.phase === "enter" || state.phase === "rest") return null;
  // 아직 첫 등장 전이면 등장 순서를 지킨다 (마운트 직후 'enter' 이벤트와 겹치지 않게)
  if (state.visits === 0) return { side: "right", phase: "enter", visits: 1 };
  return { side: state.side, phase: "enter", visits: Math.min(state.visits + 1, ROAM_MAX_VISITS) };
}
