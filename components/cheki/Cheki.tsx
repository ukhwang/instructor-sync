"use client";

import { SCENES } from "@/lib/cheki/scenes";
import { ChekiPropsSchema, type ChekiPropsInput, type ChekiScene, type Hex } from "@/lib/cheki/types";
import { useChekiStore } from "@/stores/cheki-store";
import { ChekiCanvas } from "./ChekiCanvas";
import { useChekiPlayer } from "./useChekiPlayer";

interface PlayerProps {
  scene: ChekiScene;
  scale: number;
  holdLoops: number;
  background: Hex | null;
  className?: string;
  onEnd?: () => void;
  paused?: boolean;
}

function ChekiPlayerView({ scene, scale, holdLoops, background, className, onEnd, paused = false }: PlayerProps) {
  const { state } = useChekiPlayer(scene, holdLoops, onEnd, paused);
  return <ChekiCanvas state={state} scale={scale} background={background} label={`체키 · ${SCENES[scene].name}`} className={className} />;
}

export type ChekiProps = ChekiPropsInput & {
  background?: Hex | null;
  className?: string;
  /** 대기 반복까지 끝나 대표 자세로 멈췄을 때 */
  onEnd?: () => void;
  /** 같은 장면을 처음부터 다시 틀고 싶을 때 바꾸는 값 */
  playKey?: number | string;
  /** 화면에 보이지 않는 동안 재생 루프를 멈춘다 (플로팅 체키 숨김 이동) */
  paused?: boolean;
};

/**
 * 장면 이름을 직접 받아 재생한다 (프리뷰·고정 위치용).
 * 잘못된 입력이면 기본 대기 장면으로 대체한다.
 */
export function Cheki({ background = null, className, onEnd, playKey = 0, paused = false, ...input }: ChekiProps) {
  const parsed = ChekiPropsSchema.safeParse(input);
  const { scene, scale, holdLoops } = parsed.success ? parsed.data : { scene: "idle" as const, scale: 6, holdLoops: 2 };
  return (
    <ChekiPlayerView
      key={`${scene}:${playKey}`}
      scene={scene}
      scale={scale}
      holdLoops={holdLoops}
      background={background}
      className={className}
      onEnd={onEnd}
      paused={paused}
    />
  );
}

/** 전역 체키 스토어의 장면을 재생한다. 회원 화면에는 이것 하나만 둔다 */
export function ConnectedCheki(props: Omit<ChekiProps, "scene" | "playKey">) {
  const scene = useChekiStore((s) => s.scene);
  const playId = useChekiStore((s) => s.playId);
  // 호루라기는 운동 세트 내내 보이므로 대기(박자 펀치)를 최대한 길게 튼다.
  // 그래도 유한 반복이다 — 세트가 바뀌면 workoutStart 이벤트로 처음부터 다시 튼다.
  const holdLoops = props.holdLoops ?? (scene === "whistle" ? 6 : 2);
  return <Cheki {...props} scene={scene} playKey={playId} holdLoops={holdLoops} />;
}
