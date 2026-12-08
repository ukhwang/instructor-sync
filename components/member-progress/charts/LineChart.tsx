import { formatMonthDay } from "@/lib/renewal-metrics";

/* ────────────────────────────────────────────────────────────
 * 선 그래프 (SVG 직접 구현 — 차트 라이브러리 없음)
 * - 점·툴팁 대신 마지막 값 라벨
 * - 수업일(kind='class')은 세로 점선
 * - 목표값이 있으면 가로 점선 + 라벨
 * - 선 색은 부위/측정 구분용이고, 뜻은 항상 글자(범례)로 함께 전한다.
 * ──────────────────────────────────────────────────────────── */

export interface ChartPoint {
  date: string;
  value: number;
}

export interface ChartSeries {
  key: string;
  label: string;
  points: ChartPoint[];
  tone: "brand" | "ink" | "muted";
  dashed?: boolean;
}

const TONE_COLORS: Record<ChartSeries["tone"], string> = {
  brand: "#2563eb",
  ink: "#111111",
  muted: "#9ca3af",
};

const DAY_MS = 86_400_000;

function dayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

const VIEW_W = 340;
const VIEW_H = 186;
const PAD = { left: 26, right: 40, top: 14, bottom: 26 };
const PLOT = {
  x0: PAD.left,
  x1: VIEW_W - PAD.right,
  y0: PAD.top,
  y1: VIEW_H - PAD.bottom,
};

export function LineChart({
  series,
  from,
  to,
  yMin = 0,
  yMax = 10,
  yTicks,
  markers = [],
  target,
  valueSuffix = "",
  ariaLabel,
}: {
  series: ChartSeries[];
  from: string;
  to: string;
  yMin?: number;
  yMax: number;
  yTicks?: number[];
  markers?: string[];
  target?: { value: number; label: string } | null;
  valueSuffix?: string;
  ariaLabel: string;
}) {
  const span = Math.max(1, dayNumber(to) - dayNumber(from));
  const x = (isoDate: string) =>
    PLOT.x0 + (Math.min(span, Math.max(0, dayNumber(isoDate) - dayNumber(from))) / span) * (PLOT.x1 - PLOT.x0);
  const y = (value: number) =>
    PLOT.y1 - ((Math.min(yMax, Math.max(yMin, value)) - yMin) / Math.max(1, yMax - yMin)) * (PLOT.y1 - PLOT.y0);
  const ticks = yTicks ?? [yMin, Math.round((yMin + yMax) / 2), yMax];
  const midDate = (() => {
    const mid = new Date((dayNumber(from) + Math.round(span / 2)) * DAY_MS).toISOString().slice(0, 10);
    return mid;
  })();

  // 마지막 값 라벨이 겹치지 않게 위아래로 밀어 둔다.
  const usedLabelY: number[] = [];
  const lastLabels = series
    .filter((line) => line.points.length > 0)
    .map((line) => {
      const last = line.points[line.points.length - 1];
      const px = x(last.date);
      let py = Math.min(PLOT.y1 - 2, Math.max(PLOT.y0 + 8, y(last.value)));
      while (usedLabelY.some((used) => Math.abs(used - py) < 11)) py += 11;
      usedLabelY.push(py);
      return { key: line.key, px, py, text: `${last.value}${valueSuffix}`, tone: line.tone };
    });

  return (
    <div className="min-w-0">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={ariaLabel}
        className="mx-auto h-auto w-full max-w-[440px] overflow-visible"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        <title>{ariaLabel}</title>

        {/* 가로 기준선 */}
        {ticks.map((tick) => (
          <g key={`tick-${tick}`}>
            <line
              x1={PLOT.x0}
              x2={PLOT.x1}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === yMin ? "#c9cdd2" : "#e8eaed"}
              strokeWidth={1}
            />
            <text x={PLOT.x0 - 6} y={y(tick) + 3} textAnchor="end" fontSize={9} fill="#6b7280">
              {tick}
            </text>
          </g>
        ))}

        {/* 수업일 세로 점선 */}
        {markers.map((date) => (
          <line
            key={`lesson-${date}`}
            x1={x(date)}
            x2={x(date)}
            y1={PLOT.y0}
            y2={PLOT.y1}
            stroke="#c9cdd2"
            strokeWidth={1}
            strokeDasharray="3 4"
          />
        ))}

        {/* 목표값 가로 점선 */}
        {target && (
          <g>
            <line
              x1={PLOT.x0}
              x2={PLOT.x1}
              y1={y(target.value)}
              y2={y(target.value)}
              stroke="#9ca3af"
              strokeWidth={1}
              strokeDasharray="5 5"
            />
            <text x={PLOT.x1} y={y(target.value) - 5} textAnchor="end" fontSize={9} fill="#6b7280">
              {target.label}
            </text>
          </g>
        )}

        {/* 선 */}
        {series.map((line) => {
          const color = TONE_COLORS[line.tone];
          const points = line.points.map((point) => `${x(point.date)},${y(point.value)}`);
          return (
            <g key={line.key}>
              {points.length > 1 && (
                <polyline
                  points={points.join(" ")}
                  fill="none"
                  stroke={color}
                  strokeWidth={line.tone === "brand" ? 2.4 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={line.dashed ? "5 4" : undefined}
                />
              )}
              {line.points.map((point, index) => (
                <circle
                  key={`${line.key}-${point.date}-${index}`}
                  cx={x(point.date)}
                  cy={y(point.value)}
                  r={line.tone === "brand" ? 3 : 2.5}
                  fill={line.tone === "muted" ? "#ffffff" : color}
                  stroke={color}
                  strokeWidth={1.6}
                />
              ))}
            </g>
          );
        })}

        {/* 마지막 값 라벨 */}
        {lastLabels.map((label) => (
          <text
            key={`last-${label.key}`}
            x={Math.min(PLOT.x1 + 34, label.px + 7)}
            y={label.py}
            fontSize={10}
            fontWeight={700}
            fill={TONE_COLORS[label.tone]}
          >
            {label.text}
          </text>
        ))}

        {/* x축 */}
        <text x={PLOT.x0} y={PLOT.y1 + 16} fontSize={9} fill="#6b7280">
          {formatMonthDay(from)}
        </text>
        <text x={(PLOT.x0 + PLOT.x1) / 2} y={PLOT.y1 + 16} textAnchor="middle" fontSize={9} fill="#6b7280">
          {formatMonthDay(midDate)}
        </text>
        <text x={PLOT.x1} y={PLOT.y1 + 16} textAnchor="end" fontSize={9} fill="#6b7280">
          {formatMonthDay(to)}
        </text>
      </svg>

      {series.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-ink-secondary">
          {series.map((line) => (
            <li key={`legend-${line.key}`} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block w-4 border-t-2"
                style={{
                  borderTopColor: TONE_COLORS[line.tone],
                  borderTopStyle: line.dashed ? "dashed" : "solid",
                }}
              />
              {line.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
