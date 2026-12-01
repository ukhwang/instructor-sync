"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** 기존 TrainerNav 로그아웃 동작을 그대로 옮긴 훅 (Supabase signOut → /login) */
export function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const signOut = useCallback(async () => {
    setPending(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
    } finally {
      setPending(false);
    }
  }, [router]);

  return { signOut, pending };
}
