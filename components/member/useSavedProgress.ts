"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { isQuickDemoSearch } from "@/lib/voice-coach/voice-log";

/**
 * '좀 있다 할게요' 이어하기 위치를 이 기기에만 저장한다 (서버에 보내지 않음).
 * 동작·세트 위치와 다 끝낸 동작 id 만 담는다. 최종 제출에 성공하면 지운다.
 */
const savedProgressSchema = z.object({
  itemIndex: z.number().int().min(0),
  setIndex: z.number().int().min(0),
  completedItemIds: z.array(z.string()).max(50),
  completedSets: z.number().int().min(0),
  savedAt: z.number(),
});
export type SavedProgress = z.infer<typeof savedProgressSchema>;

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const notify = () => listeners.forEach((listener) => listener());

function storageKey(homeworkId: string, quick = false) {
  // 빠른 시연(quick=1)의 이어하기 위치는 따로 둬서, 같은 기기의 정식 실험이 시연 중간부터 시작되지 않게 한다.
  return quick ? `hw-progress:${homeworkId}:quick` : `hw-progress:${homeworkId}`;
}

const noopSubscribe = () => () => {};
function readQuickDemo(): boolean {
  try {
    return isQuickDemoSearch(window.location.search);
  } catch {
    return false;
  }
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useSavedProgress(homeworkId: string) {
  const quick = useSyncExternalStore(noopSubscribe, readQuickDemo, () => false);
  const key = storageKey(homeworkId, quick);
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);

  const saved = useMemo<SavedProgress | null>(() => {
    if (!raw) return null;
    try {
      const parsed = savedProgressSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }, [raw]);

  const save = useCallback(
    (progress: Omit<SavedProgress, "savedAt">) => {
      try {
        const hasProgress = progress.itemIndex > 0 || progress.setIndex > 0 || progress.completedItemIds.length > 0;
        if (!hasProgress) return;
        window.localStorage.setItem(key, JSON.stringify({ ...progress, savedAt: Date.now() }));
      } catch {
        // 저장 공간이 막혀 있으면 이어하기만 못 할 뿐이다.
      }
      notify();
    },
    [key],
  );

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // 무시
    }
    notify();
  }, [key]);

  return { saved, save, clear };
}
