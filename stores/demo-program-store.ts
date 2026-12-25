import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  INITIAL_PROGRAM,
  finishPhase,
  goBack,
  programStateSchema,
  saveCheckpoint,
  type MeasureValues,
  type ProgramDecision,
  type ProgramState,
} from "@/lib/demo-program";

/**
 * 12주 프로그램 체험 상태 (합성 데이터 전용, 서버 데이터 아님).
 * 회원 화면을 열어 보고 돌아와도 이어지도록 이 탭의 sessionStorage 에만 둔다.
 */
interface DemoProgramStore {
  program: ProgramState;
  save: (values: MeasureValues, decision: ProgramDecision) => void;
  finish: () => void;
  back: () => void;
  restart: () => void;
}

export const useDemoProgramStore = create<DemoProgramStore>()(
  persist(
    (set) => ({
      program: INITIAL_PROGRAM,
      save: (values, decision) => set((state) => ({ program: saveCheckpoint(state.program, values, decision) })),
      finish: () => set((state) => ({ program: finishPhase(state.program) })),
      back: () => set((state) => ({ program: goBack(state.program) })),
      restart: () => set({ program: INITIAL_PROGRAM }),
    }),
    {
      name: "demo-program-v1",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ program: state.program }),
      // 저장값이 깨졌으면 버리고 처음부터 시작한다.
      merge: (persisted, current) => {
        const saved = typeof persisted === "object" && persisted !== null && "program" in persisted ? persisted.program : null;
        const parsed = programStateSchema.safeParse(saved);
        return parsed.success ? { ...current, program: parsed.data } : current;
      },
    },
  ),
);
