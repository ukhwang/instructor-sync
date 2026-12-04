import { create } from "zustand";
import { ChekiEventSchema, sceneForEvent, type ChekiEvent } from "@/lib/cheki/triggers";
import { ChekiSceneSchema, type ChekiScene } from "@/lib/cheki/types";

/**
 * 체키 "UI 전용" 상태 — 지금 어떤 장면을 틀고 있는지만 가진다.
 * 숙제·연속 기록 같은 서버 데이터는 여기 두지 않는다 (TanStack Query / 서버 컴포넌트가 소유).
 * 서버 데이터에서 계산한 값은 이벤트(emit)로만 넘긴다.
 */
interface ChekiState {
  scene: ChekiScene;
  /** 같은 장면을 다시 틀 때도 처음부터 재생되도록 바꾸는 값 */
  playId: number;
  play: (scene: ChekiScene) => void;
  emit: (event: ChekiEvent) => void;
  reset: () => void;
}

export const useChekiStore = create<ChekiState>((set) => ({
  scene: "idle",
  playId: 0,
  play: (scene) => {
    const parsed = ChekiSceneSchema.safeParse(scene);
    if (!parsed.success) return;
    set((s) => ({ scene: parsed.data, playId: s.playId + 1 }));
  },
  emit: (event) => {
    const parsed = ChekiEventSchema.safeParse(event);
    if (!parsed.success) return;
    const next = sceneForEvent(parsed.data);
    if (next) set((s) => ({ scene: next, playId: s.playId + 1 }));
  },
  reset: () => set((s) => ({ scene: "idle", playId: s.playId + 1 })),
}));
