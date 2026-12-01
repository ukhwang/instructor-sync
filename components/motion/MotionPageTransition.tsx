"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { PAGE_TRANSITION, pageVariants } from "@/lib/motion";

/** 화면·탭 전환: opacity + y 8→0, 0.22s (transform·opacity 만) */
export function MotionPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <motion.div
      key={pathname}
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={PAGE_TRANSITION}
    >
      {children}
    </motion.div>
  );
}
