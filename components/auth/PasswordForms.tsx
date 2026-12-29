"use client";

import Link from "next/link";
import { useState } from "react";
import { useRequestPasswordReset, useSetNewPassword } from "./usePasswordReset";

const shell = "mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center px-5 py-10 text-ink";

function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-700">
      {text}
    </p>
  );
}

export function RequestResetForm() {
  const [email, setEmail] = useState("");
  const { state, request } = useRequestPasswordReset();
  return (
    <main className={shell}>
      <h1 className="text-2xl font-bold">비밀번호 찾기</h1>
      {state.status === "done" ? (
        <p role="status" className="mt-4 text-[15px] leading-relaxed text-ink-secondary">
          가입된 이메일이라면 재설정 메일을 보냈어요. 이 기기에서 메일의 버튼을 눌러주세요.
        </p>
      ) : (
        <form
          className="mt-5 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void request(email);
          }}
        >
          <label className="block text-[13px] font-semibold text-ink-secondary">
            가입한 이메일
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="ds-input mt-1.5 text-[16px]"
            />
          </label>
          <ErrorNote text={state.error} />
          <button type="submit" disabled={state.status === "pending"} className="ds-btn-primary min-h-14 w-full text-base">
            {state.status === "pending" ? "보내는 중..." : "재설정 메일 받기"}
          </button>
        </form>
      )}
      <Link href="/login" className="mt-4 inline-flex min-h-11 items-center justify-center text-[13px] font-semibold text-ink-tertiary underline underline-offset-2">
        로그인으로 돌아가기
      </Link>
    </main>
  );
}

export function NewPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { state, save } = useSetNewPassword();
  if (state.status === "done") {
    return (
      <main className={shell}>
        <h1 className="text-2xl font-bold">비밀번호를 바꿨어요</h1>
        <Link href="/app" className="ds-btn-primary mt-6 flex min-h-14 w-full items-center justify-center text-base">
          시작하기
        </Link>
      </main>
    );
  }
  return (
    <main className={shell}>
      <h1 className="text-2xl font-bold">새 비밀번호 만들기</h1>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save(password, confirm);
        }}
      >
        <label className="block text-[13px] font-semibold text-ink-secondary">
          새 비밀번호 (8자 이상)
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="ds-input mt-1.5 text-[16px]" />
        </label>
        <label className="block text-[13px] font-semibold text-ink-secondary">
          한 번 더 입력
          <input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="ds-input mt-1.5 text-[16px]" />
        </label>
        <ErrorNote text={state.error} />
        <button type="submit" disabled={state.status === "pending"} className="ds-btn-primary min-h-14 w-full text-base">
          {state.status === "pending" ? "저장하는 중..." : "비밀번호 바꾸기"}
        </button>
      </form>
    </main>
  );
}
