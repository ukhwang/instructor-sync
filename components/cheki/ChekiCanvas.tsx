"use client";

import { useEffect, useRef } from "react";
import { buildLayers, outputSize, renderFrame } from "@/lib/cheki/engine";
import type { FrameState, Hex } from "@/lib/cheki/types";
import { cn } from "@/lib/utils";

export interface ChekiCanvasProps {
  state: FrameState;
  /** 정수배만. 6 → 192×264 */
  scale: number;
  /** null 이면 투명 배경 */
  background?: Hex | null;
  label: string;
  className?: string;
}

/** 프레임 상태 한 장을 그리기만 하는 화면 전용 컴포넌트 */
export function ChekiCanvas({ state, scale, background = null, label, className }: ChekiCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<ImageData | null>(null);
  const { width, height } = outputSize(scale);

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    if (!imageRef.current || imageRef.current.width !== width || imageRef.current.height !== height) {
      imageRef.current = ctx.createImageData(width, height);
    }
    renderFrame(state, buildLayers(state), imageRef.current, scale, background);
    ctx.putImageData(imageRef.current, 0, 0);
  }, [state, scale, background, width, height]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={cn("block select-none", className)}
      style={{ width, height }}
    />
  );
}
