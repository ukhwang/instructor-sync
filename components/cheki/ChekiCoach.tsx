"use client";

import { cn } from "@/lib/utils";
import type { ChekiScene } from "@/lib/cheki/types";
import type { TrainerCue, TrainerCueTone } from "@/lib/cheki/trainer";
import { Cheki } from "./Cheki";

const TONE_CLASS: Record<TrainerCueTone, string> = {
  attention: "bg-white ring-1 ring-line-strong",
  calm: "bg-white ring-1 ring-line",
  done: "bg-white ring-1 ring-line",
  work: "bg-white ring-1 ring-line",
};

export interface ChekiCoachProps {
  cue: TrainerCue;
  className?: string;
  /** 정수배만. 기본 2배 = 64×88 */
  scale?: number;
  /** 대기 구간 반복 횟수. 원장 화면은 짧게 1회만 돈다 */
  holdLoops?: number;
  /** 대사가 상태에 따라 바뀌는 자리면 화면 낭독기로도 알린다 */
  live?: boolean;
}

/**
 * 원장님 화면 인라인 체키 — 'AI 부원장 한마디'.
 *
 * 화면 모서리를 떠다니지 않고 브리핑 카드·안내 배너 안에 자리 잡는다(원장 화면 정보 밀도 보호).
 * 표정은 7fps 도트 캔버스 한 장, 대사는 한 줄. 같은 자리에서 장면만 바뀐다.
 */
export function ChekiCoach({ cue, className, scale = 2, holdLoops = 1, live = false }: ChekiCoachProps) {
  return (
    <div
      className={cn("flex items-center gap-2.5 rounded-2xl px-3 py-1", TONE_CLASS[cue.tone], className)}
      role={live ? "status" : undefined}
      aria-live={live ? "polite" : undefined}
    >
      <span className="-my-2 shrink-0" aria-hidden>
        <Cheki scene={cue.scene} scale={scale} holdLoops={holdLoops} />
      </span>
      <p className="min-w-0 text-[13px] font-semibold leading-snug text-ink">{cue.message}</p>
    </div>
  );
}

export interface ChekiReactionProps {
  scene: ChekiScene;
  className?: string;
  scale?: number;
  holdLoops?: number;
}

/** 완료 화면처럼 가운데에 잠깐 서는 체키 (공유 모달 등) */
export function ChekiReaction({ scene, className, scale = 2, holdLoops = 1 }: ChekiReactionProps) {
  return (
    <span className={cn("inline-block", className)} aria-hidden>
      <Cheki scene={scene} scale={scale} holdLoops={holdLoops} />
    </span>
  );
}
