/**
 * 앱 이벤트 → 체키 장면 규칙 (순수 함수).
 * 화면 코드는 "무슨 일이 일어났는지"만 알리고, 어떤 장면을 틀지는 여기서만 정한다.
 */
import { z } from "zod";
import type { ChekiMoveDirection } from "./move";
import type { ChekiScene } from "./types";

export const ChekiEventSchema = z.discriminatedUnion("type", [
  /** 회원 화면 첫 진입 */
  z.object({ type: z.literal("enter") }),
  /** 운동(카운트) 시작 */
  z.object({ type: z.literal("workoutStart") }),
  /** 숙제 완료 제출 성공. seed 는 숙제 id 같은 안정적인 문자열 */
  z.object({ type: z.literal("submitDone"), seed: z.string().min(1) }),
  /** 피드백에서 통증 부위를 처음 고름 */
  z.object({ type: z.literal("painSelected") }),
  /** '좀 있다 할게요' */
  z.object({ type: z.literal("postpone") }),
  /** 연속 완료 일수 (서버 데이터에서 계산해 넘긴다) */
  z.object({ type: z.literal("streak"), days: z.number().int().min(0) }),
  /** 연속으로 밀린 숙제 수 (서버 데이터에서 계산해 넘긴다) */
  z.object({ type: z.literal("missed"), count: z.number().int().min(0) }),
]);
export type ChekiEvent = z.infer<typeof ChekiEventSchema>;

/** 연속 달성 장면을 보여줄 최소 일수 */
export const STREAK_MIN_DAYS = 3;
/** 경고(레드카드) 를 보여줄 최소 연속 밀림 수 */
export const MISSED_MIN_COUNT = 2;
/** 완료 시 '의심' 장면이 나올 확률 (나머지는 '체크!') */
export const SUSPICIOUS_RATE = 0.25;

/** 같은 숙제에서는 항상 같은 결과가 나오도록 문자열을 0~1 값으로 바꾼다 */
export function seededUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * 이동(회피·배회) 방향 → 장면. **지금은 비어 있다** — 움직이는 것만으로는 장면을 바꾸지 않는다.
 * 나중에 "올라갈 때 당황한 표정" 같은 장면을 추가하면 여기 한 줄만 채우면 된다.
 *
 *   // up: "flustered",
 *   // down: "flustered",
 *
 * 붙이는 자리: `FloatingCheki` 의 `onRelocate` (아래 `sceneForMove` 참고).
 */
export const SCENE_FOR_MOVE: Partial<Record<ChekiMoveDirection, ChekiScene>> = {};

/** 이동 방향에 매핑된 장면. null 이면 지금 장면을 그대로 둔다 */
export function sceneForMove(direction: ChekiMoveDirection): ChekiScene | null {
  return SCENE_FOR_MOVE[direction] ?? null;
}

/** null 이면 장면을 바꾸지 않는다 (지금 장면 유지) */
export function sceneForEvent(event: ChekiEvent): ChekiScene | null {
  switch (event.type) {
    case "enter":
      return "idle";
    case "workoutStart":
      return "whistle";
    case "submitDone":
      return seededUnit(event.seed) < SUSPICIOUS_RATE ? "suspicious" : "check";
    case "painSelected":
      return "bandage";
    case "postpone":
      return "alarm";
    case "streak":
      return event.days >= STREAK_MIN_DAYS ? "cool" : null;
    case "missed":
      return event.count >= MISSED_MIN_COUNT ? "redCard" : null;
  }
}
