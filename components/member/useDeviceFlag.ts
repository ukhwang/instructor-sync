"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * 이 기기에서 한 번 본 화면(인사·소리 확인 등)을 기억하는 작은 표시.
 * 회원 데이터는 넣지 않는다. 저장소가 막힌 브라우저(사생활 보호 모드)에서는 매번 보여준다.
 * 서버 렌더에서는 null(모름)을 돌려 하이드레이션이 어긋나지 않게 한다.
 */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(storage: "local" | "session", key: string): boolean {
  try {
    const store = storage === "local" ? window.localStorage : window.sessionStorage;
    return store.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function useDeviceFlag(key: string, storage: "local" | "session" = "local"): [boolean | null, () => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(storage, key),
    () => null,
  );
  const mark = useCallback(() => {
    try {
      const store = storage === "local" ? window.localStorage : window.sessionStorage;
      store.setItem(key, "1");
    } catch {
      // 저장 실패는 무시 (다음에 다시 보여줄 뿐)
    }
    listeners.forEach((listener) => listener());
  }, [key, storage]);
  return [value, mark];
}
