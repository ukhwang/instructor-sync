"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { AlertCircle, ChevronRight } from "lucide-react";
import { CARD_SPRING } from "@/lib/motion";

import { cn } from "@/lib/utils";

type UrgentBannerTone = "danger" | "warning" | "default";

const TONE_CLASS: Record<UrgentBannerTone, string> = {
  danger: "bg-rose-600 text-white",
  warning: "border border-[#F59E0B]/40 bg-[#FEF3C7] text-[#92400E]",
  default: "bg-ink text-white",
};

/** 긴급 배너 — spring 26/320 로 한 번만 내려온다 (반복·깜빡임 없음) */
export function UrgentBanner({
  href,
  message,
  tone = "default",
}: {
  href: string;
  message: string;
  tone?: UrgentBannerTone;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={CARD_SPRING}
    >
      <Link
        href={href}
        data-tone={tone}
        className={cn(
          "ds-press flex min-h-14 items-center gap-3 rounded-2xl px-4",
          TONE_CLASS[tone],
        )}
      >
        <AlertCircle className="size-5 shrink-0" strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{message}</span>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </Link>
    </motion.div>
  );
}
