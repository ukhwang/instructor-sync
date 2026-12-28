import type { Metadata } from "next";
import {
  CONSENT_DISCLAIMER,
  CONSENT_ITEMS,
  CONSENT_POLICY_VERSION,
  CONSENT_SUMMARY,
  CONSENT_TITLE,
  POLICY_IS_DRAFT,
} from "@/lib/consent/policy";

export const metadata: Metadata = {
  title: "개인정보 안내 — 운동숙제",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl bg-white px-5 py-10 text-slate-900">
      <h1 className="text-3xl font-bold">{CONSENT_TITLE}</h1>
      {POLICY_IS_DRAFT && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-base font-medium text-amber-800">
          시범 운영 중인 안내문입니다. 정식 서비스 전에 내용이 바뀔 수 있어요.
        </p>
      )}
      <p className="mt-5 text-xl leading-relaxed text-slate-700">{CONSENT_SUMMARY}</p>
      {CONSENT_ITEMS.map((item) => (
        <section key={item.heading} className="mt-8">
          <h2 className="text-xl font-bold">{item.heading}</h2>
          <p className="mt-2 text-lg leading-relaxed text-slate-600">{item.body}</p>
        </section>
      ))}
      <p className="mt-10 text-base leading-relaxed text-slate-500">{CONSENT_DISCLAIMER}</p>
      <p className="mt-6 text-sm text-slate-400">안내문 버전: {CONSENT_POLICY_VERSION}</p>
    </main>
  );
}
