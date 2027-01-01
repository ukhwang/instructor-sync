"use client";

import { vibrate } from "@/lib/kakao-share";
import {
  BODY_MAP_VIEWS,
  SYMPTOM_META,
  formatDiscomfortEntryTag,
  pickPrimaryAnatomicalView,
  summarizeTriggerExercises,
  type AnatomicalView,
  type DiscomfortEntry,
  type DiscomfortReport,
  type DiscomfortSymptom,
} from "@/lib/discomfort/body-maps";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 순수 인라인 해부학 컨투어 SVG (<BodyDiscomfortMap />) + 증상 태그 칩
 *
 * - viewBox="0 0 300 400" (3:4 고정 비율), 외부 URL·<script> 0건
 * - PR #25 스타일 계승: #F5F6F8 배경, #FFFFFF 실루엣, #111111 2px 외곽선, #2563EB 포커스
 * - mode="interactive": 회원 /h/[token] 터치 선택 (상단 "뒤에서 본 모습" + 좌/우 고정, vibrate(8))
 * - mode="thumbnail": 원장 4곳 미니 썸네일 (44×58, 72×96, 90×120px)
 * ──────────────────────────────────────────────────────────── */

const INTERACTIVE_TONE: Record<
  DiscomfortSymptom,
  { fill: string; stroke: string; labelFill: string; pillFill: string; pillText: string }
> = {
  tight: {
    fill: "#E2E8F0",
    stroke: "#475569",
    labelFill: "#1E293B",
    pillFill: "#475569",
    pillText: "#FFFFFF",
  },
  sharp: {
    fill: "#FEF3C7",
    stroke: "#D97706",
    labelFill: "#92400E",
    pillFill: "#FEF3C7",
    pillText: "#92400E",
  },
  tingle: {
    fill: "#FEE2E2",
    stroke: "#DC2626",
    labelFill: "#991B1B",
    pillFill: "#DC2626",
    pillText: "#FFFFFF",
  },
};

const THUMB_FILL: Record<DiscomfortSymptom, { fill: string; stroke: string }> = {
  tight: { fill: "#64748B", stroke: "#334155" },
  sharp: { fill: "#F59E0B", stroke: "#B45309" },
  tingle: { fill: "#DC2626", stroke: "#991B1B" },
};

export type DiscomfortThumbSize = "sm" | "md" | "lg";

const THUMB_DIMENSIONS: Record<DiscomfortThumbSize, { width: number; height: number; className: string }> = {
  /** ReviewQueueSection: 44×58px */
  sm: { width: 44, height: 58, className: "w-[44px] h-[58px] rounded-[10px]" },
  /** SessionBriefingCard: 72×96px */
  md: { width: 72, height: 96, className: "w-[72px] h-[96px] rounded-[14px]" },
  /** app/app/session/[memberId]: 90×120px */
  lg: { width: 90, height: 120, className: "w-[90px] h-[120px] rounded-[16px]" },
};

export interface BodyDiscomfortMapProps {
  view?: AnatomicalView;
  entries: ReadonlyArray<DiscomfortEntry>;
  mode?: "interactive" | "thumbnail";
  thumbSize?: DiscomfortThumbSize;
  activeZoneId?: string | null;
  onZoneTap?: (zoneId: string) => void;
  className?: string;
}

export function BodyDiscomfortMap({
  view,
  entries,
  mode = "interactive",
  thumbSize = "md",
  activeZoneId = null,
  onZoneTap,
  className,
}: BodyDiscomfortMapProps) {
  const resolvedView: AnatomicalView =
    view ?? pickPrimaryAnatomicalView(entries.length > 0 ? { version: 1, entries: [...entries] } : null);
  const spec = BODY_MAP_VIEWS[resolvedView];

  const byZone = new Map<string, DiscomfortEntry>();
  for (const entry of entries) {
    const existing = byZone.get(entry.zone_id);
    if (!existing || SYMPTOM_META[entry.symptom].severity >= SYMPTOM_META[existing.symptom].severity) {
      byZone.set(entry.zone_id, entry);
    }
  }

  const onlyOther = entries.length > 0 && entries.every((entry) => entry.view === "other");
  const otherMax = onlyOther
    ? entries.reduce<DiscomfortSymptom>(
        (acc, cur) => (SYMPTOM_META[cur.symptom].severity > SYMPTOM_META[acc].severity ? cur.symptom : acc),
        entries[0].symptom,
      )
    : null;

  if (mode === "thumbnail") {
    const dim = THUMB_DIMENSIONS[thumbSize];
    const showOrientation = thumbSize !== "sm";
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border border-[#E8EAED] bg-[#F5F6F8]",
          dim.className,
          className,
        )}
        data-testid={`discomfort-thumb-${thumbSize}`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 300 400"
          width={dim.width}
          height={dim.height}
          role="img"
          aria-label={`${spec.title} 불편 부위 미니 도면`}
          className="block size-full select-none"
        >
          <rect width="300" height="400" fill="#F5F6F8" />
          {showOrientation && (
            <g aria-hidden="true">
              <text x="150" y="34" textAnchor="middle" fontSize="22" fontWeight="700" fill="#4B5563">
                후면
              </text>
              <text x="38" y="64" textAnchor="middle" fontSize="20" fontWeight="700" fill="#6B7280">
                좌
              </text>
              <text x="262" y="64" textAnchor="middle" fontSize="20" fontWeight="700" fill="#6B7280">
                우
              </text>
            </g>
          )}
          <g>
            {spec.silhouettePaths.map((d, idx) => (
              <path key={idx} d={d} fill="#FFFFFF" stroke="#111111" strokeWidth={thumbSize === "sm" ? 5 : 3.5} strokeLinejoin="round" />
            ))}
            {spec.guidePaths.map((d, idx) => (
              <path key={idx} d={d} fill="none" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
            ))}
          </g>
          <g>
            {spec.zones.map((zone) => {
              const selected = byZone.get(zone.id);
              if (!selected) return null;
              const palette = THUMB_FILL[selected.symptom];
              return (
                <path
                  key={zone.id}
                  d={zone.path}
                  fill={palette.fill}
                  fillOpacity={0.88}
                  stroke={palette.stroke}
                  strokeWidth={thumbSize === "sm" ? 4 : 3}
                  strokeLinejoin="round"
                />
              );
            })}
          </g>
          {onlyOther && otherMax && (
            <g aria-hidden="true">
              <rect
                x="56"
                y="168"
                width="188"
                height="68"
                rx="34"
                fill={THUMB_FILL[otherMax].fill}
                stroke="#FFFFFF"
                strokeWidth="4"
              />
              <text x="150" y="211" textAnchor="middle" fontSize="34" fontWeight="800" fill="#FFFFFF">
                기타
              </text>
            </g>
          )}
        </svg>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[320px] overflow-hidden rounded-[20px] border border-[#E8EAED] bg-[#F5F6F8] p-2.5",
        className,
      )}
    >
      {/* 상단 고정 방향 표기: 후면 좌/우 혼동 방지 */}
      <div className="mb-1.5 flex items-center justify-between px-2 pt-0.5 text-xs font-bold">
        <span className="rounded-full bg-white px-2.5 py-1 text-[#374151] ring-1 ring-[#E8EAED]">왼쪽</span>
        <span className="text-[13px] font-bold text-[#111111]">뒤에서 본 모습 · {spec.tabLabel}</span>
        <span className="rounded-full bg-white px-2.5 py-1 text-[#374151] ring-1 ring-[#E8EAED]">오른쪽</span>
      </div>

      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 300 400"
        role="group"
        aria-label={`${spec.title} 불편 부위 선택 도면 (뒤에서 본 모습, 왼쪽과 오른쪽 표시 고정)`}
        className="block aspect-[3/4] w-full touch-manipulation select-none"
      >
        <rect width="300" height="400" rx="16" fill="#F5F6F8" />
        {/* 좌/우 SVG 내부 고정 워터마크 */}
        <text x="28" y="34" textAnchor="start" fontSize="13" fontWeight="700" fill="#6B7280" aria-hidden="true">
          ← 왼쪽
        </text>
        <text x="150" y="34" textAnchor="middle" fontSize="13" fontWeight="700" fill="#4B5563" aria-hidden="true">
          뒤에서 본 모습
        </text>
        <text x="272" y="34" textAnchor="end" fontSize="13" fontWeight="700" fill="#6B7280" aria-hidden="true">
          오른쪽 →
        </text>

        {/* 인체 후면 외곽 실루엣 */}
        <g aria-hidden="true">
          {spec.silhouettePaths.map((d, idx) => (
            <path key={idx} d={d} fill="#FFFFFF" stroke="#111111" strokeWidth="2" strokeLinejoin="round" />
          ))}
          {spec.guidePaths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          ))}
        </g>

        {/* 7개 터치 구역 (모두 53×62 이상) */}
        {spec.zones.map((zone) => {
          const selected = byZone.get(zone.id);
          const isFocused = activeZoneId === zone.id;
          const tone = selected ? INTERACTIVE_TONE[selected.symptom] : null;
          const symptomText = selected ? SYMPTOM_META[selected.symptom].shortLabel : null;

          const handleActivate = () => {
            if (!onZoneTap) return;
            vibrate(8);
            onZoneTap(zone.id);
          };

          return (
            <g
              key={zone.id}
              role="button"
              tabIndex={0}
              aria-pressed={Boolean(selected)}
              aria-label={`${zone.label}${symptomText ? ` (${symptomText} 선택됨)` : ""}`}
              data-zone-id={zone.id}
              onClick={handleActivate}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleActivate();
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <path
                d={zone.path}
                fill={tone ? tone.fill : isFocused ? "#EEF3FF" : "#F8FAFC"}
                fillOpacity={selected ? 0.95 : 0.78}
                stroke={isFocused ? "#2563EB" : tone ? tone.stroke : "#94A3B8"}
                strokeWidth={isFocused ? 2.8 : selected ? 2.2 : 1.4}
                strokeLinejoin="round"
              />
              <text
                x={zone.labelPos.x}
                y={symptomText ? zone.labelPos.y - 6 : zone.labelPos.y + 4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill={tone ? tone.labelFill : "#374151"}
                pointerEvents="none"
              >
                {zone.shortLabel}
              </text>
              {symptomText && tone && (
                <g pointerEvents="none">
                  <rect
                    x={zone.labelPos.x - 24}
                    y={zone.labelPos.y + 1}
                    width="48"
                    height="16"
                    rx="8"
                    fill={tone.pillFill}
                  />
                  <text
                    x={zone.labelPos.x}
                    y={zone.labelPos.y + 12.5}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="800"
                    fill={tone.pillText}
                  >
                    {symptomText}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const CHIP_STYLE: Record<DiscomfortSymptom, string> = {
  tight: "bg-[#F5F6F8] text-[#374151] ring-1 ring-[#C9CDD2]",
  sharp: "bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#F59E0B]/40",
  tingle: "bg-rose-600 text-white",
};

/**
 * 원장 화면 공용: 색상 + 구역명 + 증상 라벨 병기 칩 + 유발 동작 표시
 */
export function DiscomfortReportChips({
  report,
  maxChips = 4,
  showExercise = true,
  className,
}: {
  report: DiscomfortReport;
  maxChips?: number;
  showExercise?: boolean;
  className?: string;
}) {
  const ordered = [...report.entries].sort(
    (a, b) => SYMPTOM_META[b.symptom].severity - SYMPTOM_META[a.symptom].severity,
  );
  const shown = ordered.slice(0, maxChips);
  const rest = ordered.length - shown.length;
  const triggerText = showExercise ? summarizeTriggerExercises(report) : null;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        {shown.map((entry) => (
          <span
            key={`${entry.zone_id}-${entry.custom_area ?? ""}-${entry.homework_item_id ?? ""}`}
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold leading-snug",
              CHIP_STYLE[entry.symptom],
            )}
          >
            {formatDiscomfortEntryTag(entry)}
          </span>
        ))}
        {rest > 0 && (
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-ink-tertiary">
            +{rest}곳
          </span>
        )}
      </div>
      {triggerText && (
        <p className="truncate text-xs font-semibold text-ink-secondary">
          유발 동작 · {triggerText}
        </p>
      )}
    </div>
  );
}
