"use client";

import { LogOut } from "lucide-react";
import { useSignOut } from "@/components/nav/useSignOut";

export function SignOutButton() {
  const { signOut, pending } = useSignOut();
  return (
    <button
      type="button"
      onClick={() => void signOut()}
      disabled={pending}
      className="ds-press flex min-h-14 w-full items-center gap-3 px-1 text-left text-[15px] font-medium text-ink-secondary disabled:opacity-40"
    >
      <LogOut className="size-5" strokeWidth={1.75} aria-hidden />
      {pending ? "로그아웃 중…" : "로그아웃"}
    </button>
  );
}
