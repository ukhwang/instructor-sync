"use client";

import { cn } from "@/lib/utils";
import { Cheki } from "@/components/cheki/Cheki";
import type { ChekiScene } from "@/lib/cheki/types";

/**
 * 도트 체키 (구 '연필 버디' 자리)
 *
 * Figma 시절 SVG 연필을 쓰던 자리를 도트 마스코트 `<Cheki />` 로 통일한다.
 * 한 화면에 연필이 두 종류(옛 SVG + 도트)로 섞여 보이지 않게 하는 것이 목적이라
 * 호출부는 그대로 두고 이 파일 안에서만 바꿔 끼웠다.
 *
 * `size` 는 예전 SVG 의 한 변(px)이다. 도트 체키는 32×44 무대라
 * 정수배(2·3·4…)로만 그려 픽셀이 뭉개지지 않게 가장 가까운 배율을 고른다.
 */
export function PencilBuddy({
  size = 56,
  className = "",
  scene = "idle",
  holdLoops,
}: {
  size?: number;
  className?: string;
  scene?: ChekiScene;
  holdLoops?: number;
}) {
  const scale = Math.min(12, Math.max(2, Math.round(size / 32)));
  return (
    <span className={cn("inline-flex shrink-0 items-end justify-center", className)}>
      <Cheki scene={scene} scale={scale} holdLoops={holdLoops} />
    </span>
  );
}

/** 체키 + 말풍선 (구 'MascotGuide') */
export function BuddySays({ children, label = "체키" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="flex items-start gap-3">
      <PencilBuddy size={52} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs font-semibold text-[#4B5563]">{label}</p>
        <div className="rounded-[18px] rounded-tl-md bg-[#F5F6F8] px-4 py-3 text-[16px] leading-relaxed text-[#111111]">
          {children}
        </div>
      </div>
    </div>
  );
}

/** 첫 진입 단계 표시 (Figma '● ━ ● ● ●  1/5') */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center justify-between" aria-label={`${total}단계 중 ${step}단계`}>
      <div className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={
              index + 1 === step
                ? "h-1.5 w-6 rounded-full bg-[#111111]"
                : index + 1 < step
                  ? "size-1.5 rounded-full bg-[#111111]"
                  : "size-1.5 rounded-full bg-[#C9CDD2]"
            }
          />
        ))}
      </div>
      <span className="text-sm font-semibold tabular-nums text-[#4B5563]">
        {step} / {total}
      </span>
    </div>
  );
}
