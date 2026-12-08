"use client";

import type { ReactNode } from "react";

import {
  bodyPartLabel,
  classDatesOf,
  formatChangeRate,
  formatMeasureValue,
  formatPeriod,
  isRenewalMetricsEmpty,
  measureSummary,
  painChangeVerdict,
  painPlotLines,
  unitLabel,
  type RenewalMeasure,
  type RenewalMetrics,
} from "@/lib/renewal-metrics";
import { useRenewalMetrics } from "@/components/member-progress/useRenewalMetrics";
import { KpiTile } from "@/components/member-progress/charts/KpiTile";
import { LineChart, type ChartSeries } from "@/components/member-progress/charts/LineChart";
import { WeeklyBars } from "@/components/member-progress/charts/WeeklyBars";

/* ────────────────────────────────────────────────────────────
 * 회원 상세 → 요약 탭 재등록 지표 패널.
 * 데이터: useRenewalMetrics(memberId) → get_member_renewal_metrics (TanStack Query 캐시만 사용)
 * 데모: demo prop 으로 합성 데이터를 넣으면 RPC 를 부르지 않는다 (/demo/members/[id]).
 * ──────────────────────────────────────────────────────────── */

function PanelHeader({ period }: { period: RenewalMetrics["period"] | null }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id="renewal-metrics-heading" className="ds-section-title">
          재등록 지표
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-tertiary [word-break:keep-all]">
          최근 4주 숙제·수업 기록으로 자동 계산했어요
        </p>
      </div>
      {period && <span className="shrink-0 text-xs tabular-nums text-ink-tertiary">{formatPeriod(period)}</span>}
    </div>
  );
}

function LoadingState() {
  return (
    <div aria-busy="true" aria-label="재등록 지표 불러오는 중" className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-[86px] animate-pulse rounded-[16px] bg-subtle" />
        ))}
      </div>
      <div className="h-[200px] animate-pulse rounded-[20px] bg-subtle" />
      <div className="h-[160px] animate-pulse rounded-[20px] bg-subtle" />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-[20px] bg-subtle px-5 py-10 text-center">
      <p className="text-[15px] font-bold">아직 변화를 보여 줄 기록이 없어요</p>
      <p className="mx-auto mt-1.5 max-w-[260px] text-[13px] text-ink-tertiary [word-break:keep-all]">
        숙제 기록이 2번 이상 쌓이면 변화 그래프가 그려져요
      </p>
    </div>
  );
}

function MeasureBlock({
  measure,
  from,
  to,
}: {
  measure: RenewalMeasure;
  from: string;
  to: string;
}) {
  const summary = measureSummary(measure);
  const unit = unitLabel(measure.unit);
  const values = measure.series.map((point) => point.value);
  const bounds = [...values, ...(measure.target !== null ? [measure.target] : [])];
  const low = Math.min(...bounds);
  const high = Math.max(...bounds);
  const padding = Math.max(1, Math.round((high - low) * 0.15));
  const yMin = Math.max(0, Math.floor(low - padding));
  const yMax = Math.ceil(high + padding);
  const middles = [...new Set([yMin, Math.round((yMin + yMax) / 2), yMax])];
  const series: ChartSeries[] = [
    {
      key: measure.exerciseId,
      label: measure.name,
      tone: "ink",
      points: measure.series.map((point) => ({ date: point.date, value: point.value })),
    },
  ];
  const verdictTone =
    summary.verdict === "좋아짐" ? "text-brand" : summary.verdict === "나빠짐" ? "text-red-600" : "text-ink-tertiary";

  return (
    <article className="rounded-[20px] bg-subtle px-3 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
        <p className="text-sm font-bold [word-break:keep-all]">{measure.name}</p>
        <p className="text-sm font-bold tabular-nums">
          {formatMeasureValue(summary.first, measure.unit)}
          <span className="mx-1 text-ink-tertiary">→</span>
          {formatMeasureValue(summary.latest, measure.unit)}
        </p>
      </div>
      <p className={`px-1 text-xs font-semibold ${verdictTone}`}>
        {summary.verdict ?? "측정 기록 1회"}
        {summary.verdict && summary.delta !== null && summary.delta !== 0 && (
          <span className="ml-1 font-medium text-ink-tertiary tabular-nums">
            {summary.delta > 0 ? "+" : ""}
            {summary.delta}
            {unit}
          </span>
        )}
        {measure.target !== null && (
          <span className="ml-1 font-medium text-ink-tertiary">
            · 목표 {formatMeasureValue(measure.target, measure.unit)}
          </span>
        )}
      </p>
      {measure.series.length > 1 ? (
        <div className="mt-2">
          <LineChart
            series={series}
            from={from}
            to={to}
            yMin={yMin}
            yMax={yMax}
            yTicks={middles}
            target={measure.target !== null ? { value: measure.target, label: `목표 ${formatMeasureValue(measure.target, measure.unit)}` } : null}
            valueSuffix={unit}
            ariaLabel={`${measure.name} 측정값 변화`}
          />
        </div>
      ) : null}
    </article>
  );
}

export function RenewalMetricsPanel({
  memberId,
  demo,
  legacySlot,
}: {
  memberId: string;
  /** 데모(/demo): 합성 지표. null 이면 기록 없음(빈 상태). undefined 면 RPC 조회. */
  demo?: RenewalMetrics | null;
  /** 측정 개선이 있으면 접어서 아래에 두는 기존 측정 패널(MemberProgressPanel) */
  legacySlot?: ReactNode;
}) {
  const isDemo = demo !== undefined;
  const query = useRenewalMetrics(memberId, { enabled: !isDemo });

  const metrics = isDemo ? demo : query.data?.ok ? query.data.metrics : null;
  const pending = !isDemo && query.isPending;
  const failed = !isDemo && !query.isPending && (query.isError || (query.data ? !query.data.ok : false));
  const hasMeasures = (metrics?.measures.length ?? 0) > 0;

  return (
    <section aria-labelledby="renewal-metrics-heading" className="space-y-4">
      <PanelHeader period={metrics?.period ?? null} />

      {pending && <LoadingState />}

      {failed && (
        <div role="alert" className="rounded-[20px] bg-subtle px-5 py-8 text-center">
          <p className="text-[15px] font-bold">재등록 지표를 불러오지 못했어요</p>
          <p className="mt-1.5 text-[13px] text-ink-tertiary [word-break:keep-all]">
            수업·숙제 기록은 그대로예요. 잠시 후 다시 시도해 주세요.
          </p>
          <button type="button" onClick={() => void query.refetch()} className="ds-btn-secondary mt-4 text-sm">
            다시 시도
          </button>
        </div>
      )}

      {metrics && isRenewalMetricsEmpty(metrics) && <EmptyState />}

      {metrics && !isRenewalMetricsEmpty(metrics) && (
        <div className="space-y-5">
          {/* KPI 2×2 */}
          <div className="grid grid-cols-2 gap-2.5">
            <KpiTile
              label="통증 변화"
              value={
                metrics.pain.first === null || metrics.pain.latest === null ? (
                  "–"
                ) : (
                  <>
                    {metrics.pain.first}
                    <span className="mx-1 text-[15px] font-semibold text-ink-tertiary">→</span>
                    {metrics.pain.latest}
                  </>
                )
              }
              hint={
                metrics.pain.first === null
                  ? "통증 기록 없음"
                  : [
                      bodyPartLabel(metrics.pain.primaryBodyPartId),
                      formatChangeRate(metrics.pain.changeRate),
                      painChangeVerdict(metrics.pain.changeRate),
                    ]
                      .filter(Boolean)
                      .join(" · ")
              }
              tone={
                painChangeVerdict(metrics.pain.changeRate) === "나아짐"
                  ? "good"
                  : painChangeVerdict(metrics.pain.changeRate) === "더 아픔"
                    ? "bad"
                    : "default"
              }
            />
            <KpiTile
              label="4주 이행률"
              value={metrics.adherence.last4Weeks === null ? "–" : Math.round(metrics.adherence.last4Weeks * 100)}
              unit={metrics.adherence.last4Weeks === null ? undefined : "%"}
              hint={`${metrics.adherence.done}/${metrics.adherence.planned}일 수행`}
            />
            <KpiTile
              label="출석률"
              value={metrics.attendance.rate === null ? "–" : Math.round(metrics.attendance.rate * 100)}
              unit={metrics.attendance.rate === null ? undefined : "%"}
              hint={`출석 ${metrics.attendance.completed}회 · 노쇼 ${metrics.attendance.noShow}회`}
            />
            <KpiTile
              label="원장 확인"
              value={metrics.reviewedCount}
              unit="건"
              hint="최근 4주 확인한 운동 기록"
            />
          </div>

          {/* 통증 추이 */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-bold">통증 추이</h3>
              <span className="shrink-0 text-xs text-ink-tertiary">0 없음 · 10 심함</span>
            </div>
            <div className="rounded-[20px] bg-subtle px-3 pb-2 pt-4">
              {painPlotLines(metrics.pain.series).length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-tertiary">통증 기록이 없어요</p>
              ) : (
                <LineChart
                  series={painPlotLines(metrics.pain.series).map((line, index) => ({
                    key: line.key,
                    label: line.label,
                    points: line.points,
                    tone: line.legacy ? "muted" : index === 0 ? "brand" : "ink",
                    dashed: line.legacy,
                  }))}
                  from={metrics.period.from}
                  to={metrics.period.to}
                  yMin={0}
                  yMax={10}
                  yTicks={[0, 5, 10]}
                  markers={classDatesOf(metrics.pain.series)}
                  valueSuffix="점"
                  ariaLabel="부위별 통증 점수 추이"
                />
              )}
              <p className="mt-1 px-1 text-xs text-ink-tertiary [word-break:keep-all]">
                점선 = 수업일 · 부위는 최근 기록이 많은 순서로 최대 2개
              </p>
            </div>
          </section>

          {/* 주간 이행률 */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-bold">주간 이행률</h3>
              <span className="shrink-0 text-xs text-ink-tertiary">최근 8주</span>
            </div>
            <div className="rounded-[20px] bg-subtle px-3 pb-3 pt-3">
              <WeeklyBars weekly={metrics.adherence.weekly} />
            </div>
          </section>

          {/* 측정 개선 */}
          {hasMeasures && (
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-bold">측정 개선</h3>
                <span className="shrink-0 text-xs text-ink-tertiary">평가 동작</span>
              </div>
              <div className="space-y-2.5">
                {metrics.measures.slice(0, 2).map((measure) => (
                  <MeasureBlock
                    key={measure.exerciseId}
                    measure={measure}
                    from={metrics.period.from}
                    to={metrics.period.to}
                  />
                ))}
              </div>
              {metrics.measures.length > 2 && (
                <p className="px-1 text-xs text-ink-tertiary">
                  평가 동작 {metrics.measures.length}개 중 2개만 보여요
                </p>
              )}
            </section>
          )}
        </div>
      )}

      {/* 기존 측정 패널: 새 지표에 측정 개선이 보이면 접어서 아래로 */}
      {legacySlot && (
        <details open={!hasMeasures} className="border-t border-line pt-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold [word-break:keep-all]">
            <span>기존 측정 기록</span>
            <span className="text-xs font-medium text-ink-tertiary">
              {hasMeasures ? "그래프에 없던 목표·재평가 직접 입력" : "목표·재평가 직접 입력"}
            </span>
          </summary>
          <div className="pt-4">{legacySlot}</div>
        </details>
      )}
    </section>
  );
}
