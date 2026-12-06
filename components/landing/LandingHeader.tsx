"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChekiMark } from "@/components/cheki/ChekiLogo";
import { cn } from "@/lib/utils";

/**
 * 랜딩 상단 고정 헤더.
 * - 스크롤하면 아래에 얇은 경계선이 생긴다 (애플식 블러 바).
 * - 다크 스포트라이트 섹션 위에 올라가면 헤더도 어두워진다.
 */
export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [onDark, setOnDark] = useState(false);

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
      const loop = document.getElementById("landing-loop");
      if (!loop) {
        setOnDark(false);
        return;
      }
      const rect = loop.getBoundingClientRect();
      setOnDark(rect.top <= 32 && rect.bottom >= 32);
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b pt-[env(safe-area-inset-top)] backdrop-blur-[20px] backdrop-saturate-150",
        "transition-[background-color,border-color] duration-300",
        onDark
          ? "border-white/10 bg-[#111827]/70"
          : scrolled
            ? "border-[#111827]/[0.09] bg-white/85"
            : "border-transparent bg-white/70",
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-[1040px] items-center justify-between px-[22px] sm:px-7 lg:h-[62px]">
        <Link href="/" aria-label="운동숙제 홈" className="flex min-w-0 items-center gap-2.5">
          <ChekiMark size={32} className="rounded-[9px] shadow-[0_1px_2px_rgba(17,24,39,0.14)]" />
          <span
            className={cn(
              "whitespace-nowrap text-[16.5px] font-extrabold tracking-[-0.045em] transition-colors duration-300",
              onDark ? "text-[#F5F5F7]" : "text-[#111827]",
            )}
          >
            운동숙제
          </span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3" aria-label="주요 메뉴">
          <Link
            href="/login"
            className={cn(
              "inline-flex h-8 items-center rounded-full px-1 text-[13.5px] font-semibold transition-colors duration-200",
              onDark ? "text-[#F5F5F7]/80 hover:text-white" : "text-[#111827]/75 hover:text-[#111827]",
            )}
          >
            강사 로그인
          </Link>
          <Link
            href="/demo"
            className={cn(
              "inline-flex h-8 items-center rounded-full px-[15px] text-[13.5px] font-bold transition duration-200 active:scale-[0.96]",
              onDark
                ? "bg-[#F5F5F7] text-[#111827]"
                : "bg-[#2563EB] text-white shadow-[0_4px_14px_-6px_rgba(37,99,235,0.7)] hover:bg-[#1D4ED8]",
            )}
          >
            체험하기
          </Link>
        </nav>
      </div>
    </header>
  );
}
