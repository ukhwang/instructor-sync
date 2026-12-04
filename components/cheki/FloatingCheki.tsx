"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  INITIAL_ROAM,
  ROAM_ENTER_EASING,
  ROAM_OFFSET_PX,
  ROAM_TIMING,
  advance,
  appear,
  interrupt,
  type RoamState,
} from "@/lib/cheki/roam";
import { useChekiStore } from "@/stores/cheki-store";
import { ConnectedCheki } from "./Cheki";

/**
 * 모서리 배회 플로팅 체키 (Edge-Peek Roaming)
 *
 * 회원 화면 아래쪽 모서리에 붙어 우하단 → 좌하단을 한두 번 오가며 장면을 튼다.
 * - `fixed` + `pointer-events-none`: 아래 버튼(시작하기·기록 보내기)을 절대 가리지 않는다.
 * - 움직임은 `transform: translate3d(...)` 와 `opacity` 뿐이다 (layout 속성 애니메이션 없음).
 * - 숨김 이동 1.5초 동안은 `visibility: hidden` + 재생 루프 정지로 CPU·램을 쓰지 않는다.
 * - '동작 줄이기'가 켜져 있으면 배회하지 않고 우하단 정지 컷으로만 보여준다.
 * - 전역 스토어의 playId 가 오르면(앱 이벤트) 숨김/퇴장 중이어도 그 자리에서 다시 나타난다.
 */
export function FloatingCheki({
  scale = 2,
  /** 화면 아래 여백(px). 하단 액션 바(h-16) 위에 뜬다 */
  bottom = 96,
}: {
  scale?: number;
  bottom?: number;
}) {
  const reduced = useReducedMotion() === true;
  const [roam, setRoam] = useState<RoamState>(INITIAL_ROAM);

  // 첫 등장 — 첫 페인트(화면 밖) 뒤에 우하단으로 뿅
  useEffect(() => {
    if (reduced) return;
    const id = window.requestAnimationFrame(() => setRoam((state) => appear(state) ?? state));
    return () => window.cancelAnimationFrame(id);
  }, [reduced]);

  // 단계별 시간 — 끝나면 다음 상태로 (정착이면 그대로)
  useEffect(() => {
    if (reduced) return;
    const delay =
      roam.phase === "enter"
        ? ROAM_TIMING.enterMs
        : roam.phase === "rest"
          ? ROAM_TIMING.restMs
          : roam.phase === "exit"
            ? ROAM_TIMING.exitMs
            : roam.visits === 0
              ? null
              : ROAM_TIMING.hiddenMs;
    if (delay === null) return;
    const id = window.setTimeout(() => setRoam((state) => advance(state) ?? state), delay);
    return () => window.clearTimeout(id);
  }, [reduced, roam.phase, roam.side, roam.visits]);

  // 앱 이벤트 우선 인터럽트 — 숨김/퇴장 중이었으면 지금 코너에서 바로 나타난다.
  // (스토어 구독 콜백에서 반응해야 이벤트가 온 순간 바로 틀린다)
  const seenPlayId = useRef<number>(0);
  useEffect(() => {
    if (reduced) return;
    seenPlayId.current = useChekiStore.getState().playId;
    return useChekiStore.subscribe((state) => {
      if (state.playId === seenPlayId.current) return;
      seenPlayId.current = state.playId;
      setRoam((current) => interrupt(current) ?? current);
    });
  }, [reduced]);

  if (reduced) {
    return (
      <Layer bottom={bottom}>
        <div style={{ position: "absolute", right: 12, bottom: 0, pointerEvents: "none" }}>
          <ConnectedCheki scale={scale} paused />
        </div>
      </Layer>
    );
  }

  const away = roam.phase === "hidden" || roam.phase === "exit";
  const offset = roam.side === "right" ? ROAM_OFFSET_PX : -ROAM_OFFSET_PX;

  const style: CSSProperties = {
    position: "absolute",
    bottom: 0,
    right: roam.side === "right" ? 12 : "auto",
    left: roam.side === "left" ? 12 : "auto",
    visibility: roam.phase === "hidden" ? "hidden" : "visible",
    opacity: away ? 0 : 1,
    transform: `translate3d(${away ? offset : 0}px, 0, 0)`,
    transition:
      roam.phase === "hidden"
        ? "none" // 코너를 바꿀 때는 애니메이션 없이 순간 이동
        : roam.phase === "exit"
          ? `transform ${ROAM_TIMING.exitMs}ms ease-in, opacity ${ROAM_TIMING.exitMs}ms ease-in`
          : `transform ${ROAM_TIMING.enterMs}ms ${ROAM_ENTER_EASING}, opacity ${Math.round(ROAM_TIMING.enterMs / 2)}ms ease-out`,
    willChange: roam.phase === "hidden" ? undefined : "transform, opacity",
  };

  return (
    <Layer bottom={bottom}>
      <div style={style} aria-hidden={roam.phase === "hidden"}>
        {/* 숨김 상태에서는 7fps 루프를 멈춰 전력·램을 쓰지 않는다 */}
        <ConnectedCheki scale={scale} paused={roam.phase === "hidden"} />
      </div>
    </Layer>
  );
}

/** 화면을 덮지 않으면서 모서리에만 붙는 컨테이너 (모바일 폭 기준으로 정렬, 높이 0) */
function Layer({ bottom, children }: { bottom: number; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 mx-auto w-full max-w-md"
      style={{ bottom, height: 0 }}
    >
      {children}
    </div>
  );
}
