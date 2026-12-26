"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import {
  CONSENT_AGREE_BUTTON,
  CONSENT_CHECKBOX_LABEL,
  CONSENT_DECLINE_BUTTON,
  CONSENT_DISCLAIMER,
  CONSENT_ITEMS,
  CONSENT_SUMMARY,
  CONSENT_TITLE,
  POLICY_IS_DRAFT,
} from "@/lib/consent/policy";
import { cn } from "@/lib/utils";

export interface ConsentGateProps {
  open: boolean;
  error: string | null;
  onAgree: () => void;
  onDecline: () => void;
}

/** 회원 건강정보 동의 화면. 상태는 부모(useConsent)가 갖고, 이 컴포넌트는 체크 여부만 안다. */
export function ConsentGate({ open, error, onAgree, onDecline }: ConsentGateProps) {
  const [checked, setChecked] = useState<boolean>(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-title"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white text-slate-900"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),24px)]">
        <ShieldCheck className="size-12 text-[#3182F6]" strokeWidth={1.6} aria-hidden />
        <h1 id="consent-title" className="mt-4 text-[26px] font-bold leading-snug">
          {CONSENT_TITLE}
        </h1>
        {POLICY_IS_DRAFT && (
          <p className="mt-2 inline-block self-start rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
            시범 운영 안내문
          </p>
        )}
        <p className="mt-4 text-xl leading-relaxed text-slate-700">{CONSENT_SUMMARY}</p>

        <div className="mt-6 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {CONSENT_ITEMS.map((item) => (
            <details key={item.heading} className="group px-4">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-lg font-bold">
                {item.heading}
                <span aria-hidden className="text-2xl text-slate-400 transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-4 text-lg leading-relaxed text-slate-600">{item.body}</p>
            </details>
          ))}
        </div>

        <p className="mt-4 text-base leading-relaxed text-slate-500">{CONSENT_DISCLAIMER}</p>
        <a href="/privacy" target="_blank" rel="noreferrer" className="mt-3 text-base font-semibold text-[#3182F6] underline">
          전체 내용 보기
        </a>

        <label className="mt-6 flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-4">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="mt-0.5 size-7 shrink-0 accent-[#3182F6]"
          />
          <span className="text-lg font-bold leading-snug">{CONSENT_CHECKBOX_LABEL}</span>
        </label>

        <div className="mt-auto pt-6">
          {error && (
            <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-4 py-3 text-base font-medium text-rose-700">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={onAgree}
            disabled={!checked}
            className={cn(
              "flex h-16 w-full items-center justify-center rounded-2xl text-[22px] font-bold transition-transform duration-150 active:scale-[0.97]",
              checked ? "bg-[#3182F6] text-white shadow-lg shadow-[#3182F6]/25" : "bg-slate-200 text-slate-500",
            )}
          >
            {CONSENT_AGREE_BUTTON}
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="mt-3 flex h-14 w-full items-center justify-center rounded-2xl text-lg font-semibold text-slate-500 transition-colors active:bg-slate-100"
          >
            {CONSENT_DECLINE_BUTTON}
          </button>
        </div>
      </div>
    </div>
  );
}
