"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordMemberConsentAction } from "@/app/actions/member-link";

export function useMemberConsent(token: string) {
  const router = useRouter();
  const [privacy, setPrivacy] = useState(false);
  const [health, setHealth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = privacy && health;

  const submit = () => {
    if (!ready || pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await recordMemberConsentAction({ token, privacy: true, health: true });
        if (result.ok) router.refresh();
        else setError(result.message);
      } catch {
        setError("인터넷 연결을 확인하고 한 번 더 눌러주세요.");
      }
    });
  };
  return { privacy, setPrivacy, health, setHealth, ready, pending, error, submit };
}
