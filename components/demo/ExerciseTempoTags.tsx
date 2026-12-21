import {
  TEMPO_TIER_META,
  TEMPO_TIERS,
  demoTempoSamples,
  findDemoExerciseMeta,
  type DemoExerciseMeta,
} from "@/lib/exercises/demo-exercise-meta";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 시연용: 동작마다 주동근·협동근 태그와 템포 티어(느리게 5초 / 보통 3초 / 빠르게 1.5초)를 보여준다.
 * 데이터는 lib/exercises/demo-exercise-meta.ts (free-exercise-db 기반 정적 샘플)만 쓴다.
 * ──────────────────────────────────────────────────────────── */

function TempoBadge({ meta, size = "sm" }: { meta: DemoExerciseMeta; size?: "xs" | "sm" }) {
  const tier = TEMPO_TIER_META[meta.tempo];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full font-bold",
        size === "xs" ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[11px]",
        tier.chip,
      )}
    >
      템포 {tier.label}
    </span>
  );
}

function MuscleChip({ role, muscle, size }: { role: "주동근" | "협동근"; muscle: string; size: "xs" | "sm" }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full font-semibold",
        size === "xs" ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[11px]",
        role === "주동근" ? "bg-[#111111] text-white" : "bg-[#F1F3F5] text-[#374151]",
      )}
    >
      {role} {muscle}
    </span>
  );
}

/** 동작 이름 아래에 붙이는 한 줄 태그. 모르는 동작이면 아무것도 그리지 않는다. */
export function ExerciseTempoTags({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: "xs" | "sm";
  className?: string;
}) {
  const meta = findDemoExerciseMeta(name);
  if (!meta) return null;
  return (
    <span className={cn("mt-1 flex flex-wrap gap-1", className)} data-testid="exercise-tempo-tags">
      <TempoBadge meta={meta} size={size} />
      {meta.primary.map((muscle) => (
        <MuscleChip key={`p-${muscle}`} role="주동근" muscle={muscle} size={size} />
      ))}
      {meta.synergists.map((muscle) => (
        <MuscleChip key={`s-${muscle}`} role="협동근" muscle={muscle} size={size} />
      ))}
    </span>
  );
}

function sourceLabel(meta: DemoExerciseMeta): string {
  return meta.source.kind === "free-exercise-db" ? `free-exercise-db · ${meta.source.id}` : "앱 기본 동작";
}

/** 동작 한 개를 카드로: 이름 + 출처 + 템포 + 근육 태그 */
export function ExerciseMetaCard({ name }: { name: string }) {
  const meta = findDemoExerciseMeta(name);
  return (
    <div className="rounded-xl border border-[var(--ui-border)] bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold text-ink">{name}</p>
        {meta ? <span className="shrink-0 text-[10px] text-[var(--ui-text-secondary)]">{sourceLabel(meta)}</span> : null}
      </div>
      <ExerciseTempoTags name={name} />
    </div>
  );
}

/** 템포 3티어 설명표: 티어마다 1회당 초와 대표 동작 */
export function TempoTierLegend() {
  return (
    <div className="grid gap-2 sm:grid-cols-3" aria-label="템포 3티어">
      {TEMPO_TIERS.map((tier) => {
        const meta = TEMPO_TIER_META[tier];
        const samples = demoTempoSamples(tier, 3);
        return (
          <div key={tier} className="rounded-xl border border-[var(--ui-border)] bg-white p-3">
            <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold", meta.chip)}>{meta.label}</span>
            <p className="mt-1.5 text-sm font-bold text-ink">{meta.group}</p>
            <p className="mt-0.5 text-xs text-[var(--ui-text-secondary)]">{samples.map((sample) => sample.name).join(" · ")}</p>
          </div>
        );
      })}
    </div>
  );
}
