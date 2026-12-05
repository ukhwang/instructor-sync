"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { isDemoMode } from "@/lib/demo";
import { ChekiLogo } from "@/components/cheki/ChekiLogo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const supabase = createClient();

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name: email.split("@")[0] },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setMessage({
          text: "회원가입이 완료되었습니다. 확인 이메일을 확인하시거나 로그인해주세요.",
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        router.push("/app");
      }
    } catch (err: unknown) {
      const text =
        err instanceof Error ? err.message : "로그인 처리 중 오류가 발생했습니다.";
      setMessage({ text, error: true });
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = () => {
    router.push("/app");
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-white px-5 py-10 text-ink">
      <div className="w-full max-w-[400px]">
        {/* Brand Header */}
        <div className="mb-10">
          <Link href="/" aria-label="운동숙제 홈" className="ds-press inline-flex rounded-xl">
            <ChekiLogo size={44} wordmarkClassName="text-[28px]" className="gap-3" />
          </Link>
          <p className="mt-2.5 text-[15px] text-ink-tertiary">
            강사 전용 로그인 / 2분 만에 숙제 링크 생성
          </p>
        </div>

        {/* Login Box */}
        <div>
          <h2 className="mb-5 text-xl font-bold">
            {isSignUp ? "강사 회원가입" : "강사 로그인"}
          </h2>

          {message && (
            <div
              className={`mb-4 rounded-xl px-3.5 py-3 text-[13px] font-semibold ${
                message.error ? "bg-red-50 text-red-700" : "bg-subtle text-ink"
              }`}
            >
              {message.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                강사 이메일
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trainer@gym.com"
                className="ds-input text-[15px]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                비밀번호
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="ds-input text-[15px]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="ds-btn-primary mt-3 min-h-14 w-full text-base"
            >
              {loading
                ? "처리 중..."
                : isSignUp
                ? "강사 계정 생성하기"
                : "대시보드 로그인"}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center text-[13px] font-semibold">
            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="min-h-11 text-ink-tertiary underline underline-offset-2 hover:text-ink"
            >
              {isSignUp
                ? "이미 계정이 있으신가요? 로그인"
                : "계정이 없으신가요? 회원가입"}
            </button>
          </div>

          {isDemoMode() && (
            <div className="mt-6 border-t border-line pt-5">
              <button
                type="button"
                onClick={handleDemoLogin}
                className="ds-btn-secondary w-full text-sm"
              >
                데모 모드로 입장
              </button>
              <p className="mt-1.5 text-center text-xs text-ink-tertiary">
                샘플 데이터로 핵심 흐름을 바로 확인합니다
              </p>
            </div>
          )}
        </div>

        {/* 로그인 없이 체험: DB·인증과 무관한 클라이언트 샌드박스(/demo). 프로덕션에서도 항상 노출. */}
        <Link
          href="/demo"
          className="ds-press mt-8 flex min-h-16 w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-subtle px-4 py-3 text-center"
        >
          <span className="text-[15px] font-bold">로그인 없이 1분 체험하기</span>
          <span className="text-xs text-ink-tertiary">
            샘플 데이터로 원장 화면을 바로 체험합니다 · 저장되지 않음
          </span>
        </Link>
      </div>
    </div>
  );
}
