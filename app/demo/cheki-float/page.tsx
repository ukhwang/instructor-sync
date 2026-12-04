"use client";

import { useState } from "react";
import { FloatingCheki } from "@/components/cheki/FloatingCheki";
import type { ChekiMove } from "@/lib/cheki/move";
import { useChekiStore } from "@/stores/cheki-store";

export default function FloatingChekiPreview() {
  const scene = useChekiStore((s) => s.scene);
  const playId = useChekiStore((s) => s.playId);
  const [move, setMove] = useState<ChekiMove | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-5 pb-6 pt-10">
      <p className="text-lg font-medium text-[#6B7280]">QA · 모서리 배회 플로팅 체키</p>
      <h1 className="mt-1 text-2xl font-bold">아래 버튼이 가려지지 않아야 한다</h1>
      <p id="qa-state" className="mt-2 text-sm tabular-nums text-[#4B5563]">
        scene {scene} · playId {playId}
      </p>
      {/* 이동 표정 훅 확인용 — 회피로 비켜날 때 마지막 이동이 보인다 (docs 5-1) */}
      <p id="qa-move" className="mt-1 text-sm tabular-nums text-[#4B5563]">
        move {move ? `${move.direction} · dx ${move.dx} · dy ${move.dy}` : "—"}
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => useChekiStore.getState().emit({ type: "workoutStart" })}
          className="min-h-11 rounded-xl bg-[#F5F6F8] text-sm font-bold"
        >
          workoutStart
        </button>
        <button
          type="button"
          onClick={() => useChekiStore.getState().emit({ type: "painSelected" })}
          className="min-h-11 rounded-xl bg-[#F5F6F8] text-sm font-bold"
        >
          painSelected
        </button>
        <button
          type="button"
          onClick={() => useChekiStore.getState().emit({ type: "submitDone", seed: "hw-1" })}
          className="min-h-11 rounded-xl bg-[#F5F6F8] text-sm font-bold"
        >
          submitDone
        </button>
      </div>
      <div className="mt-auto space-y-2 pt-8">
        <button id="qa-cta" type="button" className="h-16 w-full rounded-2xl bg-[#2563EB] text-[20px] font-bold text-white">
          시작하기 (터치 확인)
        </button>
        <button type="button" className="h-11 w-full text-[14px] font-semibold text-[#374151]">
          소리 없이 직접 넘길게요
        </button>
      </div>
      <FloatingCheki scale={2} onRelocate={setMove} />
    </main>
  );
}
