import { formatMonthDay, weeklyRate, type WeeklyAdherence } from "@/lib/renewal-metrics";

/* 최근 8주 주간 이행률 막대 (SVG 직접 구현). 현재 주(마지막)만 코발트, 지난 주는 잉크 회색. */

const VIEW_W = 340;
const VIEW_H = 148;
const PLOT = { x0: 8, x1: 332, top: 20, bottom: 108 };

export function WeeklyBars({ weekly }: { weekly: WeeklyAdherence[] }) {
  if (weekly.length === 0) {
    return <p className="py-8 text-center text-sm text-ink-tertiary">아직 주간 기록이 없어요</p>;
  }

  const slot = (PLOT.x1 - PLOT.x0) / weekly.length;
  const barWidth = Math.min(24, slot * 0.58);
  const hasPlanned = weekly.some((week) => week.planned > 0);

  return (
    <div className="min-w-0">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label="최근 8주 주간 이행률"
        className="mx-auto h-auto w-full max-w-[440px]"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        <title>최근 8주 주간 이행률</title>
        <line x1={PLOT.x0} x2={PLOT.x1} y1={PLOT.bottom} y2={PLOT.bottom} stroke="#c9cdd2" strokeWidth={1} />

        {weekly.map((week, index) => {
          const rate = weeklyRate(week);
          const isCurrent = index === weekly.length - 1;
          const centerX = PLOT.x0 + slot * index + slot / 2;
          const barX = centerX - barWidth / 2;
          const height = rate === null ? 0 : Math.max(3, rate * (PLOT.bottom - PLOT.top));
          const fill = isCurrent ? "#2563eb" : "#111111";
          return (
            <g key={week.weekStart}>
              {/* 트랙 */}
              <rect
                x={barX}
                y={PLOT.top}
                width={barWidth}
                height={PLOT.bottom - PLOT.top}
                rx={5}
                fill="#ffffff"
              />
              {rate !== null && (
                <rect
                  x={barX}
                  y={PLOT.bottom - height}
                  width={barWidth}
                  height={height}
                  rx={5}
                  fill={fill}
                  opacity={isCurrent ? 1 : 0.82}
                />
              )}
              <text
                x={centerX}
                y={PLOT.bottom - height - 6}
                textAnchor="middle"
                fontSize={9}
                fontWeight={700}
                fill={rate === null ? "#9ca3af" : isCurrent ? "#2563eb" : "#111111"}
              >
                {rate === null ? "–" : `${Math.round(rate * 100)}%`}
              </text>
              <text x={centerX} y={PLOT.bottom + 14} textAnchor="middle" fontSize={8.5} fill="#6b7280">
                {formatMonthDay(week.weekStart)}
              </text>
              {isCurrent && (
                <text x={centerX} y={PLOT.bottom + 25} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#111111">
                  이번 주
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 px-1 text-xs text-ink-tertiary [word-break:keep-all]">
        {hasPlanned ? "막대 = 수행한 날 ÷ 예정된 숙제 날 · 100%가 만점이에요" : "아직 예정된 숙제 날이 없어요"}
      </p>
    </div>
  );
}
