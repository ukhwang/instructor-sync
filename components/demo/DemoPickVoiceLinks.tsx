"use client";

import { Volume2, VolumeX, Zap } from "lucide-react";

import { vibrate } from "@/lib/kakao-share";
import { demoVoicePath, type DemoPickItem } from "@/lib/demo-pick";
import { cn } from "@/lib/utils";

/**
 * 원장이 고른 운동으로 회원 음성 코치(/h/demo-token?exp=1&voice=…&pick=…)를 여는 링크 3개.
 * 고른 운동이 없으면 아무것도 그리지 않는다(기본 실험 링크는 따로 있다).
 */
export function DemoPickVoiceLinks({
  items,
  className,
  title = "고른 운동으로 음성 코치 바로 체험",
}: {
  items: readonly DemoPickItem[];
  className?: string;
  title?: string;
}) {
  if (items.length === 0) return null;
  const links = [
    { key: "on", label: "음성 켬", href: demoVoicePath(items, { voice: "on" }), icon: Volume2, primary: true },
    { key: "off", label: "음성 끔", href: demoVoicePath(items, { voice: "off" }), icon: VolumeX, primary: false },
    { key: "quick", label: "빠른 시연", href: demoVoicePath(items, { voice: "on", quick: true }), icon: Zap, primary: false },
  ];
  return (
    <div className={cn("rounded-2xl border border-[var(--ui-border)] bg-white p-3", className)} data-testid="demo-pick-voice-links">
      <p className="text-sm font-bold text-ink">{title}</p>
      <ul className="mt-1 space-y-0.5 text-xs text-ink-secondary">
        {items.map((item) => (
          <li key={`${item.name}-${item.sets}-${item.reps}`}>
            {item.name} · {item.sets}세트 × {item.reps}
          </li>
        ))}
      </ul>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {links.map(({ key, label, href, icon: Icon, primary }) => (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => vibrate(8)}
            className={cn(
              "flex min-h-11 items-center justify-center gap-1 rounded-xl text-[13px] font-bold transition-transform active:scale-[0.98]",
              primary ? "bg-ink text-white" : "bg-subtle text-ink-secondary",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </a>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-ink-tertiary">이 기록은 기본 숙제 실험 기록과 따로 저장돼요.</p>
    </div>
  );
}
