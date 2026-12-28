"use client";

import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { setConsentAction } from "@/app/actions/consent";

interface UseConsentInput {
  token: string;
  /**
   * 서버가 확인한 "현재 동의서 버전에 동의했는가".
   * null = 아직 모름 (휴대폰 확인 화면처럼 숙제를 열기 전). 값이 오면 그때 한 번만 반영한다.
   */
  serverAgreed: boolean | null;
}

/**
 * 건강정보 동의 상태 머신.
 *  - needsConsent  : 진입 단계로 동의 화면을 보여야 하는가 (처음 열었는데 동의가 없을 때)
 *  - overlayOpen   : 운동 도중 다시 받는 동의 화면 (본 화면을 없애지 않고 위에 덮는다)
 *  - agreed        : 지금 기록을 서버에 보낼 수 있는 상태인가
 *
 * 낙관적 전략: [동의하고 시작]을 누르면 서버 응답을 기다리지 않고 바로 진행한다.
 * 저장에 실패하면 오버레이로 되돌리고 이유를 보여준다. 동의 없이 기록이 저장되는 일은 없다
 * (서버가 제출 때마다 동의를 다시 확인한다).
 * 동의 여부는 서버 데이터지만 이 화면 한 곳에서만 쓰는 일회성 상태라 Zustand 로 복제하지 않는다.
 */
export function useConsent({ token, serverAgreed }: UseConsentInput) {
  const [known, setKnown] = useState<boolean>(false);
  const [agreed, setAgreed] = useState<boolean>(false);
  const [needsConsent, setNeedsConsent] = useState<boolean>(false);
  const [overlayOpen, setOverlayOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 서버 값이 처음 도착하는 렌더에서 한 번만 상태로 옮긴다 (이후 값은 사용자의 선택이 이긴다).
  if (!known && serverAgreed !== null) {
    setKnown(true);
    setAgreed(serverAgreed);
    setNeedsConsent(!serverAgreed);
  }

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
    setNeedsConsent(false);
    setOverlayOpen(false);
    save(true, () => {
      setAgreed(false);
      setOverlayOpen(true);
    });
  }, [save]);

  /** 동의하지 않고 운동만 본다. 서버에 아무것도 보내지 않는다. */
  const decline = useCallback(() => {
    setError(null);
    setAgreed(false);
    setNeedsConsent(false);
    setOverlayOpen(false);
  }, []);

  const withdraw = useCallback(() => {
    setAgreed(false);
    save(false, () => setAgreed(true));
  }, [save]);

  /** 기록을 보내려는데 동의가 없을 때 등, 운동 화면 위에 동의 화면을 다시 연다 */
  const reopen = useCallback(() => {
    setAgreed(false);
    setError(null);
    setOverlayOpen(true);
  }, []);

  return {
    known,
    agreed,
    needsConsent,
    overlayOpen,
    error,
    pending: mutation.isPending,
    agree,
    decline,
    withdraw,
    reopen,
  };
}
