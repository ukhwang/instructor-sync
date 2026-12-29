import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/components/auth/PasswordForms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "새 비밀번호 — 운동숙제", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) return <NewPasswordForm />;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center px-5 py-10 text-ink">
      <h1 className="text-2xl font-bold">링크가 끝났거나 이미 썼어요</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-secondary">
        재설정 메일을 다시 받아주세요. 메일은 요청한 기기와 같은 브라우저에서 열어야 해요.
      </p>
      <Link href="/forgot-password" className="ds-btn-primary mt-6 flex min-h-14 w-full items-center justify-center text-base">
        메일 다시 받기
      </Link>
    </main>
  );
}
