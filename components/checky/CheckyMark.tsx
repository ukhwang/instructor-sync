import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * 체키 로고 마크(연필 끝 + ✓). public/brand/checky-mark*.svg 와 같은 도형을 인라인으로 그린다.
 * - tone="duo": 잉크 #111827 + 코발트 #2563EB (기본)
 * - tone="mono": 잉크 한 색
 * - tone="current": 부모 글자색(currentColor) 한 색
 */
export type CheckyMarkTone = "duo" | "mono" | "current";

const INK = "#111827";
const COBALT = "#2563EB";

export function CheckyMark({
  size = 24,
  tone = "duo",
  title,
  className,
}: {
  size?: number;
  tone?: CheckyMarkTone;
  /** 넣으면 role="img" 로 읽히고, 없으면 장식(aria-hidden)으로 둔다. */
  title?: string;
  className?: string;
}) {
  const maskId = `checky-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ink = tone === "current" ? "currentColor" : INK;
  const accent = tone === "duo" ? COBALT : ink;
  // 16px 이하에서는 눈·지우개 선을 빼서 뭉개지지 않게 한다.
  const tiny = size <= 20;

  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect width="48" height="48" fill="#fff" />
          <path d="M28.55 34.63 L19.08 26.62" stroke="#000" strokeWidth={tiny ? 2.2 : 1.4} />
          {tiny ? null : (
            <>
              <path d="M39.85 21.28 L30.38 13.27" stroke="#000" strokeWidth="1.4" />
              <circle cx="31.86" cy="24.99" r="1.35" fill="#000" />
              <circle cx="28.04" cy="21.76" r="1.35" fill="#000" />
            </>
          )}
        </mask>
      </defs>
      <path d="M7.5 27 L18 37.5" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
      <g mask={`url(#${maskId})`} fill={ink}>
        <path d="M27.78 33.99 L41.27 18.05 Q43.29 15.67 40.9 13.65 L37.73 10.96 Q35.35 8.95 33.33 11.33 L19.84 27.27 Z" />
        <path d="M18 37.5 L27.78 33.99 L19.84 27.27 Z" />
      </g>
      <path d="M18 37.5 L23.87 35.39 L19.11 31.36 Z" fill={accent} />
    </svg>
  );
}

/** 마크 + '운동숙제' 글자. 글자는 사이트 폰트 스택을 그대로 쓰고 자간만 조정한다. */
export function CheckyLockup({
  size = 28,
  tone = "duo",
  className,
  textClassName,
}: {
  size?: number;
  tone?: CheckyMarkTone;
  className?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <CheckyMark size={size} tone={tone} />
      <span className={cn("font-bold tracking-[-0.03em]", textClassName)}>운동숙제</span>
    </span>
  );
}
