"use client";

import { useEffect, useMemo } from "react";
import { checkyBus } from "./bus";

export interface CheckyControls {
  /** 제출·완료 같은 좋은 순간: 점프 + 코발트 체크 */
  cheer(): void;
  /** 오래 걸리는 작업 동안 생각하는 동작 */
  think(on: boolean): void;
  /** 화면을 가리면 안 되는 순간 이동을 멈춤 */
  hold(on: boolean): void;
}

/** 화면 코드에서 체키에게 신호를 보내는 훅. 레이어가 없으면 아무 일도 일어나지 않는다. */
export function useChecky(): CheckyControls {
  return useMemo<CheckyControls>(
    () => ({
      cheer: () => checkyBus.emit({ type: "cheer" }),
      think: (on) => checkyBus.emit({ type: "think", on }),
      hold: (on) => checkyBus.emit({ type: "hold", on }),
    }),
    [],
  );
}

/** active 인 동안 체키가 '생각 중' 동작을 하게 한다. */
export function useCheckyThinking(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    checkyBus.emit({ type: "think", on: true });
    return () => checkyBus.emit({ type: "think", on: false });
  }, [active]);
}
