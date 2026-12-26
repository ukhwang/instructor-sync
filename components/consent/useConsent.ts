"use client";

import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { setConsentAction } from "@/app/actions/consent";

interface UseConsentInput {
  token: string;
  /** 서버가 이 회원의 현재 동의서 버전 동의 여부를 알려준 값 */
  initialAgreed: boolean;
}

/**
 * 건강정보 동의 상태 머신.
 * - 낙관적 전략: [동의하고 시작]을 누르면 서버 응답을 기다리지 않고 바로 운동 화면으로 간다.
 *   저장에 실패하면 동의 화면으로 되돌리고 이유와 재시도를 보여준다 (동의 없이 기록이 전송되지 않는다 —
 *   서버도 제출 시 동의를 다시 확인한다).
 * - 동의 여부는 서버 데이터지만 이 화면 한 곳에서만 쓰이는 일회성 상태라 Zustand 로 복제하지 않는다.
 */
export function useConsent({ token, initialAgreed }: UseConsentInput) {
  const [agreed, setAgreed] = useState<boolean>(initialAgreed);
  const [gateOpen, setGateOpen] = useState<boolean>(!initialAgreed);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (next: boolean) => setConsentAction({ token, agreed: next }),
  });

  const save = useCallback(
    (next: boolean, rollback: () => void) => {
      setError(null);
      mutation.mutate(next, {
        onSuccess: (result) => {
          if (!result.ok) {
            rollback();
            setError(result.message);
          }
        },
        onError: () => {
          rollback();
          setError("저장하지 못했어요. 인터넷을 확인하고 한 번 더 눌러주세요");
        },
      });
    },
    [mutation],
  );

  const agree = useCallback(() => {
    setAgreed(true);
    setGateOpen(false);
    save(true, () => {
      setAgreed(false);
      setGateOpen(true);
    });
  }, [save]);

  /** 동의하지 않고 운동만 본다. 서버에 아무것도 보내지 않는다. */
  const decline = useCallback(() => {
    setError(null);
    setAgreed(false);
    setGateOpen(false);
  }, []);

  const withdraw = useCallback(() => {
    setAgreed(false);
    save(false, () => setAgreed(true));
  }, [save]);

  /** 기록을 보내려는데 동의가 없을 때 등, 동의 화면을 다시 연다 */
  const reopen = useCallback(() => {
    setAgreed(false);
    setError(null);
    setGateOpen(true);
  }, []);

  return { agreed, gateOpen, error, pending: mutation.isPending, agree, decline, withdraw, reopen };
}
