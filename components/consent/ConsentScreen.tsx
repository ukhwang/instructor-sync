"use client";

import { motion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";

import { StepDots } from "@/components/member/PencilBuddy";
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
import { PRESS_SCALE } from "@/lib/motion";

export interface ConsentScreenProps {
  /** 진입 단계로 보일 때만 넘긴다. 운동 중 다시 열 때는 생략(점 없음). */
  step?: number;
  totalSteps?: number;
  error: string | null;
  pending: boolean;
  onAgree: () => void;
  onDecline: () => void;
}

const screenClass =
  "mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-6 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),20px)] text-[#111111]";

/** 회원 건강정보 동의 화면. 상태는 부모(useConsent)가 갖고, 이 컴포넌트는 체크 여부만 안다. */
export function ConsentScreen({ step, totalSteps, error, pending, onAgree, onDecline }: ConsentScreenProps) {
  const [checked, setChecked] = useState<boolean>(false);

  return (
    <main className={screenClass} aria-labelledby="consent-title">
      {step !== undefined && totalSteps !== undefined ? <StepDots step={step} total={totalSteps} /> : null}

      <div className="mt-5 flex flex-1 flex-col">
        <ShieldCheck className="size-11 text-[#2563EB]" strokeWidth={1.6} aria-hidden />
        <h1 id="consent-title" className="mt-4 text-[26px] font-bold leading-snug tracking-tight">
          {CONSENT_TITLE}
        </h1>
        {POLICY_IS_DRAFT ? (
          <p className="mt-2 inline-block self-start rounded-full bg-[#FEF3C7] px-3 py-1 text-[13px] font-bold text-[#92400E]">
            시범 운영 안내문
          </p>
        ) : null}
        <p className="mt-4 text-[18px] leading-relaxed text-[#374151]">{CONSENT_SUMMARY}</p>

        <div className="mt-5 divide-y divide-[#E8EAED] rounded-2xl border border-[#E8EAED]">
          {CONSENT_ITEMS.map((item) => (
            <details key={item.heading} className="group px-4">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-[17px] font-bold">
                {item.heading}
                <span aria-hidden className="text-2xl text-[#9CA3AF] transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-4 text-[16px] leading-relaxed text-[#4B5563]">{item.body}</p>
            </details>
          ))}
        </div>

        <p className="mt-4 text-[14px] leading-relaxed text-[#6B7280]">{CONSENT_DISCLAIMER}</p>
        <a
          href="/privacy"
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex min-h-11 items-center self-start text-[15px] font-semibold text-[#2563EB] underline"
        >
          전체 내용 보기
        </a>

        <label className="mt-4 flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl bg-[#F5F6F8] p-4">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="mt-0.5 size-7 shrink-0 accent-[#2563EB]"
          />
          <span className="text-[17px] font-bold leading-snug">{CONSENT_CHECKBOX_LABEL}</span>
        </label>
      </div>

      <div className="pt-6">
        {error ? (
          <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-4 py-3 text-base font-medium text-rose-700">
            {error}
          </p>
        ) : null}
        <motion.button
          type="button"
          whileTap={!checked || pending ? undefined : { scale: PRESS_SCALE }}
          onClick={onAgree}
          disabled={!checked || pending}
          className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#2563EB] px-5 text-[17px] font-bold text-white disabled:bg-[#ECEEF1] disabled:text-[#6B7280]"
        >
          {CONSENT_AGREE_BUTTON}
        </motion.button>
        <button
          type="button"
          onClick={onDecline}
          className="mt-2 flex min-h-14 w-full items-center justify-center rounded-2xl text-[16px] font-semibold text-[#6B7280] transition-colors active:bg-[#F5F6F8]"
        >
          {CONSENT_DECLINE_BUTTON}
        </button>
      </div>
    </main>
  );
}
