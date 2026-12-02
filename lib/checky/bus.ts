/**
 * 체키 신호용 아주 작은 pub/sub.
 * 화면 코드는 체키 레이어를 몰라도 되고, 레이어가 없으면(다른 경로·SSR) 신호는 그냥 버려진다.
 */
export type CheckyMessage =
  | { readonly type: "cheer" }
  | { readonly type: "think"; readonly on: boolean }
  | { readonly type: "hold"; readonly on: boolean }
  | { readonly type: "layer"; readonly on: boolean };

export type CheckyListener = (message: CheckyMessage) => void;

export interface CheckyBus {
  emit(message: CheckyMessage): void;
  subscribe(listener: CheckyListener): () => void;
  listenerCount(): number;
}

export function createCheckyBus(): CheckyBus {
  const listeners = new Set<CheckyListener>();
  return {
    emit(message) {
      for (const listener of [...listeners]) {
        try {
          listener(message);
        } catch {
          // 체키가 실패해도 화면 흐름(제출·출제)은 절대 막지 않는다.
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    listenerCount() {
      return listeners.size;
    },
  };
}

export const checkyBus: CheckyBus = createCheckyBus();
