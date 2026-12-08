import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * 2×2 KPI 타일 하나. 숫자는 tabular-nums 로 흔들리지 않게, 라벨은 keep-all 로 끊지 않는다.
 * 카드 테두리 대신 톤(bg-subtle)만 쓴다 — 화면에 카드가 겹겹이 쌓이지 않도록.
 */
export function KpiTile({
  label,
  value,
  unit,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "default" | "good" | "bad" | "muted";
}) {
  return (
    <div className="min-w-0 rounded-[16px] bg-subtle px-4 py-3.5" aria-label={label}>
      <p className="text-xs font-semibold text-ink-tertiary [word-break:keep-all]">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-0.5 text-[22px] font-bold leading-none tracking-tight tabular-nums text-ink">
        {value}
        {unit && <span className="text-[13px] font-semibold text-ink-tertiary">{unit}</span>}
      </p>
      {hint && (
        <p
          className={cn(
            "mt-1.5 text-xs [word-break:keep-all]",
            tone === "good"
              ? "font-semibold text-brand"
              : tone === "bad"
                ? "font-semibold text-red-600"
                : "font-medium text-ink-tertiary",
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
