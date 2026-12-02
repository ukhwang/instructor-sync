/**
 * 체키 모션 정책. 성능·접근성 규칙을 한 곳에서 정한다.
 * - 탭이 숨겨졌거나(document.hidden) 화면 밖이면 반복 동작·깜빡임·배회를 모두 멈춘다.
 * - prefers-reduced-motion 이면 정지된 한 프레임만 보여 주고, 상태·위치 전환은 0.2초 페이드로만 한다.
 */
export interface CheckyMotionEnv {
  readonly reducedMotion: boolean;
  readonly pageHidden: boolean;
  readonly inView: boolean;
  /** 모달·운동 진행 화면 등으로 멈춰야 할 때 */
  readonly held?: boolean;
}

export interface CheckyMotionPolicy {
  /** 숨쉬기·걷기 같은 반복 동작 */
  readonly loops: boolean;
  /** 3~6초 무작위 깜빡임 */
  readonly blink: boolean;
  /** 포즈(팔·다리·표정) 바뀔 때 */
  readonly poseTransition: "spring" | "fade" | "instant";
  /** 구역 사이 이동 방식 */
  readonly travel: "walk" | "fade" | "none";
  readonly fadeSeconds: number;
}

export const REDUCED_FADE_SECONDS = 0.2;

export function resolveMotionPolicy(env: CheckyMotionEnv): CheckyMotionPolicy {
  if (env.pageHidden || !env.inView) {
    return { loops: false, blink: false, poseTransition: "instant", travel: "none", fadeSeconds: 0 };
  }
  if (env.reducedMotion) {
    return {
      loops: false,
      blink: false,
      poseTransition: "fade",
      travel: env.held ? "none" : "fade",
      fadeSeconds: REDUCED_FADE_SECONDS,
    };
  }
  if (env.held) {
    return { loops: false, blink: false, poseTransition: "spring", travel: "none", fadeSeconds: REDUCED_FADE_SECONDS };
  }
  return { loops: true, blink: true, poseTransition: "spring", travel: "walk", fadeSeconds: REDUCED_FADE_SECONDS };
}

/** 체키 크기별 디테일 단계: 작을수록 눈을 키우고 눈썹·입을 뺀다(24px에서도 눈·카드·심이 보이게). */
export type CheckyDetail = "small" | "full";

export function detailForSize(size: number): CheckyDetail {
  return size < 40 ? "small" : "full";
}

/** 화면에 그려지는 선 굵기(px)를 본문 아이콘(lucide 2px@24) 수준으로 맞추기 위한 viewBox 단위 굵기 */
export function strokeForSize(size: number, viewBox = 64): number {
  const targetPx = size <= 32 ? 1.35 : size <= 72 ? 1.75 : 2.25;
  return Math.round((targetPx * viewBox * 100) / size) / 100;
}
