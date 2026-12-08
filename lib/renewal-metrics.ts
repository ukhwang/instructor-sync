import { z } from "zod";

/* ────────────────────────────────────────────────────────────
 * 재등록 지표 (`get_member_renewal_metrics`) 응답 계약 + 화면 계산 보조.
 *
 * - 계약 원본: docs/DATA_V2_EXERCISE_LOOP_PLAN_2026-12-09.md §5-3,
 *   supabase/migrations/20261209010000_data_v2_rpc.sql §9
 * - 이 파일은 순수 함수만 둔다(네트워크·React·DB 접근 없음).
 *   RPC 호출은 lib/renewal-metrics-data.ts, 훅은 components/member-progress/useRenewalMetrics.ts.
 * ──────────────────────────────────────────────────────────── */

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 형식이어야 합니다");

export const renewalMetricsSchema = z.object({
  period: z.object({ from: isoDateSchema, to: isoDateSchema }),
  pain: z.object({
    primaryBodyPartId: z.string().nullable(),
    first: z.number().nullable(),
    latest: z.number().nullable(),
    changeRate: z.number().nullable(),
    series: z.array(
      z.object({
        date: isoDateSchema,
        bodyPartId: z.string().nullable(),
        score: z.number(),
        kind: z.enum(["class", "home"]),
      }),
    ),
  }),
  adherence: z.object({
    last4Weeks: z.number().nullable(),
    done: z.number().int(),
    planned: z.number().int(),
    weekly: z.array(
      z.object({ weekStart: isoDateSchema, done: z.number().int(), planned: z.number().int() }),
    ),
  }),
  attendance: z.object({
    rate: z.number().nullable(),
    completed: z.number().int(),
    noShow: z.number().int(),
  }),
  measures: z.array(
    z.object({
      exerciseId: z.string(),
      name: z.string(),
      unit: z.string().nullable(),
      betterDirection: z.enum(["up", "down"]).nullable(),
      target: z.number().nullable(),
      series: z.array(z.object({ date: isoDateSchema, value: z.number() })),
    }),
  ),
  reviewedCount: z.number().int(),
});

export type RenewalMetrics = z.infer<typeof renewalMetricsSchema>;
export type PainSeriesPoint = RenewalMetrics["pain"]["series"][number];
export type WeeklyAdherence = RenewalMetrics["adherence"]["weekly"][number];
export type RenewalMeasure = RenewalMetrics["measures"][number];

/** body_parts 시드(supabase/migrations/20261209000000_data_v2_expand.sql)와 같은 코드·이름 */
export const BODY_PART_LABELS: Record<string, string> = {
  upper: "상체",
  lower: "하체",
  trunk: "몸통",
  neck: "목",
  shoulder: "어깨",
  elbow: "팔꿈치",
  wrist: "손목",
  upper_back: "등 상부",
  lower_back: "허리",
  hip: "골반·고관절",
  knee: "무릎",
  ankle: "발목",
  foot: "발",
};

export function bodyPartLabel(bodyPartId: string | null | undefined): string {
  if (!bodyPartId) return "부위 미기록";
  return BODY_PART_LABELS[bodyPartId] ?? bodyPartId;
}

export function unitLabel(unit: string | null | undefined): string {
  if (!unit) return "";
  return ({ deg: "°", cm: "cm", sec: "초", rep: "회", kg: "kg" } as Record<string, string>)[unit] ?? unit;
}

/** `120°` / `18초` / `6kg` — 각도만 기호를 붙여 쓴다. */
export function formatMeasureValue(value: number | null | undefined, unit: string | null | undefined): string {
  if (value === null || value === undefined) return "–";
  const label = unitLabel(unit);
  return label === "°" ? `${value}°` : label ? `${value} ${label}` : String(value);
}

/** 0.85 → `85%`, null → null */
export function formatRatePercent(rate: number | null | undefined, digits = 0): string | null {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return null;
  return `${(rate * 100).toFixed(digits)}%`;
}

/** −0.571 → `−57%` (U+2212), 0.05 → `+5%`, 0 → `0%` */
export function formatChangeRate(changeRate: number | null | undefined): string | null {
  if (changeRate === null || changeRate === undefined || Number.isNaN(changeRate)) return null;
  const percent = Math.round(changeRate * 100);
  if (percent === 0) return "0%";
  return `${percent < 0 ? "−" : "+"}${Math.abs(percent)}%`;
}

/** 통증 변화 판정: 내려가면 나아짐. 색만으로 전하지 않도록 문구를 함께 쓴다. */
export function painChangeVerdict(changeRate: number | null | undefined): "나아짐" | "그대로" | "더 아픔" | null {
  if (changeRate === null || changeRate === undefined) return null;
  const percent = Math.round(changeRate * 100);
  if (percent < 0) return "나아짐";
  if (percent > 0) return "더 아픔";
  return "그대로";
}

/** `2026-11-02` → `11.2` */
export function formatMonthDay(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return month && day ? `${Number(month)}.${Number(day)}` : isoDate;
}

/** `{from:'2026-11-11', to:'2026-12-08'}` → `11.11 – 12.8` */
export function formatPeriod(period: RenewalMetrics["period"]): string {
  return `${formatMonthDay(period.from)} – ${formatMonthDay(period.to)}`;
}

export interface PainPlotPoint {
  date: string;
  value: number;
}

export interface PainPlotLine {
  key: string;
  label: string;
  legacy: boolean;
  points: PainPlotPoint[];
}

function sortByDate(points: PainPlotPoint[]): PainPlotPoint[] {
  return [...points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * 통증 선: 기록이 가장 많은 부위 최대 2개 + (있으면) 부위 미기록 레거시 선 1개.
 * 같은 날 여러 기록은 그대로 두고 선은 날짜 순으로 잇는다(마지막 값이 그날 마지막 기록).
 */
export function painPlotLines(series: readonly PainSeriesPoint[], maxParts = 2): PainPlotLine[] {
  const grouped = new Map<string | null, PainPlotPoint[]>();
  for (const point of series) {
    const list = grouped.get(point.bodyPartId) ?? [];
    list.push({ date: point.date, value: point.score });
    grouped.set(point.bodyPartId, list);
  }

  const lines: PainPlotLine[] = [...grouped.entries()]
    .filter((entry): entry is [string, PainPlotPoint[]] => entry[0] !== null)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, maxParts)
    .map(([id, points]) => ({ key: id, label: bodyPartLabel(id), legacy: false, points: sortByDate(points) }));

  const legacy = grouped.get(null);
  if (legacy && legacy.length > 0) {
    lines.push({ key: "legacy", label: "부위 미기록", legacy: true, points: sortByDate(legacy) });
  }
  return lines;
}

/** 수업일 세로 점선: `kind='class'`로 기록된 통증 측정 날짜 */
export function classDatesOf(series: readonly PainSeriesPoint[]): string[] {
  return [...new Set(series.filter((point) => point.kind === "class").map((point) => point.date))].sort();
}

/** 그래프를 그릴 만큼 기록이 쌓였는지 (통증 + 측정 기록 1건 이하면 빈 상태) */
export function renewalRecordCount(metrics: RenewalMetrics): number {
  return metrics.pain.series.length + metrics.measures.reduce((sum, measure) => sum + measure.series.length, 0);
}

export function isRenewalMetricsEmpty(metrics: RenewalMetrics): boolean {
  return renewalRecordCount(metrics) <= 1;
}

export interface MeasureSummary {
  first: number | null;
  latest: number | null;
  delta: number | null;
  verdict: "좋아짐" | "나빠짐" | "변화 없음" | null;
}

/** 평가 동작의 첫 값 → 최근 값과 개선 방향(better_direction)에 따른 판정 */
export function measureSummary(measure: RenewalMeasure): MeasureSummary {
  const values = sortByDate(measure.series.map((point) => ({ date: point.date, value: point.value })));
  if (values.length === 0) return { first: null, latest: null, delta: null, verdict: null };
  const first = values[0].value;
  const latest = values[values.length - 1].value;
  const delta = Math.round((latest - first) * 100) / 100;
  if (values.length === 1) return { first, latest, delta: 0, verdict: null };
  if (delta === 0) return { first, latest, delta, verdict: "변화 없음" };
  if (!measure.betterDirection) return { first, latest, delta, verdict: null };
  const improved = measure.betterDirection === "up" ? delta > 0 : delta < 0;
  return { first, latest, delta, verdict: improved ? "좋아짐" : "나빠짐" };
}

/** 주간 이행률(%) — 예정이 없으면 null */
export function weeklyRate(week: WeeklyAdherence): number | null {
  if (week.planned <= 0) return null;
  return Math.min(1, week.done / week.planned);
}
