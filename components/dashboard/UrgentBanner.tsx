"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { AlertCircle, ChevronRight } from "lucide-react";
import { CARD_SPRING } from "@/lib/motion";

/** 긴급 배너 — spring 26/320 로 한 번만 내려온다 (반복·깜빡임 없음) */
export function UrgentBanner({ href, message }: { href: string; message: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={CARD_SPRING}
    >
      <Link
        href={href}
        className="ds-press flex min-h-14 items-center gap-3 rounded-2xl bg-ink px-4 text-white"
      >
        <AlertCircle className="size-5 shrink-0" strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{message}</span>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </Link>
    </motion.div>
  );
}
