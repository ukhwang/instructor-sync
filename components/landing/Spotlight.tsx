"use client";

import { useEffect, useRef } from "react";

/**
 * 애플식 다크 스포트라이트.
 * 스크롤에 따라 문장이 하나씩 화면 중앙에 가까워지며 밝아지고, 브리핑 카드가 따라 올라온다.
 * '동작 줄이기'면 스크롤 계산을 하지 않고 처음부터 다 보이게 둔다.
 */
export function Spotlight() {
  const sectionRef = useRef<HTMLElement>(null);
  const linesRef = useRef<Array<HTMLParagraphElement | null>>([]);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    section.classList.add("is-live");

    const clamp = (value: number, min: number, max: number) => (value < min ? min : value > max ? max : value);
    let ticking = false;

    const paint = () => {
      ticking = false;
      const vh = window.innerHeight;
      const box = section.getBoundingClientRect();
      if (box.bottom < -200 || box.top > vh + 200) return;

      const focus = vh * 0.78;
      const span = vh * 0.3;

      linesRef.current.forEach((el) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const p = clamp((focus - rect.top) / span, 0, 1);
        el.style.opacity = (0.2 + 0.8 * p).toFixed(3);
        el.style.transform = `translateY(${((1 - p) * 22).toFixed(1)}px)`;
        el.style.filter = `blur(${((1 - p) * 4).toFixed(2)}px)`;
      });

      const card = cardRef.current;
      if (card) {
        const rect = card.getBoundingClientRect();
        const p = clamp((vh * 1.02 - rect.top) / (vh * 0.42), 0, 1);
        card.style.opacity = p.toFixed(3);
        card.style.transform = `translateY(${((1 - p) * 20).toFixed(1)}px)`;
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(paint);
      }
    };

    paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section
      id="landing-loop"
      ref={sectionRef}
      className="landing-spot relative overflow-hidden bg-[#111827] px-[22px] py-24 text-center text-[#F5F5F7] sm:px-7 sm:py-[104px] lg:py-[132px]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[-30%] top-[-18%] h-[70%] bg-[radial-gradient(48%_60%_at_50%_30%,rgba(37,99,235,0.30),transparent_70%)]"
      />

      <div className="relative z-[2] mx-auto max-w-[900px]">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#F5F5F7]/45">The loop</p>
        <h2 className="mx-auto mt-[18px] max-w-[12em] text-[clamp(29px,7.6vw,54px)] font-extrabold leading-[1.18] tracking-[-0.05em] break-keep">
          수업은 50분,
          <br />
          <span className="text-[#F5F5F7]/35">회원 관리는 일주일 내내.</span>
        </h2>

        <div className="mx-auto mt-[52px] flex max-w-[16.4em] flex-col gap-11 lg:max-w-[20em] lg:gap-[30px]">
          <p
            ref={(el) => {
              linesRef.current[0] = el;
            }}
            className="landing-spot-line text-[clamp(19px,5.4vw,30px)] font-bold leading-[1.45] tracking-[-0.045em] break-keep text-balance text-[#F5F5F7]"
          >
            카톡방에 묻히던 운동 영상과 텍스트.
          </p>
          <p
            ref={(el) => {
              linesRef.current[1] = el;
            }}
            className="landing-spot-line text-[clamp(19px,5.4vw,30px)] font-bold leading-[1.45] tracking-[-0.045em] break-keep text-balance text-[#F5F5F7]"
          >
            <span className="text-[#7DA6FF]">링크 하나면</span> 회원은 설치 없이 10초 만에 따라 합니다.
          </p>
          <p
            ref={(el) => {
              linesRef.current[2] = el;
            }}
            className="landing-spot-line text-[clamp(19px,5.4vw,30px)] font-bold leading-[1.45] tracking-[-0.045em] break-keep text-balance text-[#F5F5F7]"
          >
            완료도, 통증도. 남긴 기록은 다음 수업 <span className="text-[#7DA6FF]">3초 브리핑</span>이 됩니다.
          </p>
        </div>

        <div
          ref={cardRef}
          className="landing-spot-card mx-auto mt-[72px] max-w-[386px] rounded-[20px] border border-white/10 bg-white/[0.055] p-[18px] text-left backdrop-blur-[12px]"
        >
          <div className="mb-[13px] flex items-center justify-between">
            <span className="text-[11.5px] font-bold tracking-[0.02em] text-[#F5F5F7]/55">다음 수업 브리핑</span>
            <span className="rounded-[6px] bg-[#2563EB]/[0.28] px-[7px] py-[3px] font-mono text-[10px] font-semibold tracking-[0.04em] text-[#BFD3FF]">
              3.0s
            </span>
          </div>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F5F5F7]/90">
            <span className="w-11 shrink-0 text-[11px] font-semibold text-[#F5F5F7]/40">지난주</span>
            3회 완료 · 1회 못 함
          </div>
          <div className="mt-[7px] flex items-center gap-2 text-[13px] font-semibold text-[#F5F5F7]/90">
            <span className="w-11 shrink-0 text-[11px] font-semibold text-[#F5F5F7]/40">통증</span>
            무릎 1회 · 오른쪽
          </div>
          <p className="mt-[14px] border-t border-white/[0.09] pt-[13px] text-[13.5px] font-semibold leading-[1.55] tracking-[-0.03em] text-[#DCE3F0]">
            “지난주에 무릎이 불편했다고 했죠. 오늘은 <b className="font-bold text-white">스쿼트 깊이만</b> 줄여볼게요.”
          </p>
        </div>
      </div>
    </section>
  );
}
