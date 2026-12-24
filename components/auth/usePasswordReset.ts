"use client";

import { useState } from "react";
import { z } from "zod";
import { safeAuthMessage } from "@/lib/legal";
import { createClient } from "@/lib/supabase/client";

const emailSchema = z.email();
export const newPasswordSchema = z.string().min(8).max(72);

export type ResetState = { status: "idle" | "pending" | "done"; error: string | null };

/** 재설정 메일 요청. 가입 여부를 알려 주지 않도록 항상 같은 안내를 보여 준다. */
export function useRequestPasswordReset() {
  const [state, setState] = useState<ResetState>({ status: "idle", error: null });
  const request = async (email: string) => {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) return setState({ status: "idle", error: "이메일 주소를 확인해주세요." });
    setState({ status: "pending", error: null });
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) return setState({ status: "idle", error: safeAuthMessage(error.message) });
      setState({ status: "done", error: null });
    } catch {
      setState({ status: "idle", error: "인터넷 연결을 확인하고 다시 눌러주세요." });
    }
  };
  return { state, request };
}

export function useSetNewPassword() {
  const [state, setState] = useState<ResetState>({ status: "idle", error: null });
  const save = async (password: string, confirm: string) => {
    if (!newPasswordSchema.safeParse(password).success) {
      return setState({ status: "idle", error: "비밀번호는 8자 이상으로 만들어주세요." });
    }
    if (password !== confirm) return setState({ status: "idle", error: "두 비밀번호가 서로 달라요." });
    setState({ status: "pending", error: null });
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) return setState({ status: "idle", error: safeAuthMessage(error.message) });
      setState({ status: "done", error: null });
    } catch {
      setState({ status: "idle", error: "인터넷 연결을 확인하고 다시 눌러주세요." });
    }
  };
  return { state, save };
}
