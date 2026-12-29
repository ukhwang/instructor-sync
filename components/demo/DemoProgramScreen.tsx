"use client";

import { ArrowRight, Check, ChevronLeft, Minus, Plus, RotateCcw, Smartphone, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { LineChart } from "@/components/member-progress/charts/LineChart";
import {
  CHECKPOINT_WEEKS,
  MEASURES,
  MEASURE_KEYS,
  PHASE_WEEKS,
  PROGRAM_TITLE,
  SESSIONS_PER_WEEK,
  compareMeasure,
  type ChangeTone,
  type MeasureKey,
  type MeasureValues,
  type ProgramDecision,
  type SafetySignal,
} from "@/lib/demo-program";
import { addDays, kstDateOf } from "@/lib/schedule-schemas";
import { cn } from "@/lib/utils";

import { PROGRAM_MEMBER_NAME, useDemoProgram, useMeasureForm, useProgramPhase, useProgramReport } from "./useDemoProgram";

/* ────────────────────────────────────────────────────────────
 * 12주 프로그램 체험 (/demo/program)
 * 측정 → 4주 운동 → 다시 측정 … → 12주 리포트. 한 화면에 할 일 하나만 둔다.
 * ──────────────────────────────────────────────────────────── */

const CHECKPOINT_LABELS = ["시작", "4주", "8주", "12주"] as const;

const TONE_CLASS: Record<ChangeTone, string> = {
  better: "text-brand",
  same: "text-ink-tertiary",
  worse: "text-[var(--ds-danger)]",
};

function Timeline({ measured }: { measured: number }) {
  return (
    <ol className="flex items-start" aria-label="12주 진행">
      {CHECKPOINT_LABELS.map((label, index) => {
        const done = index < measured;
        const current = index === measured;
        return (
          <li key={label} className="relative flex flex-1 flex-col items-center gap-1.5" aria-current={current ? "step" : undefined}>
            {index > 0 ? (
              <span
                aria-hidden
                className={cn("absolute right-1/2 top-3.5 h-0.5 w-full", index <= measured ? "bg-ink" : "bg-line")}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 flex size-7 items-center justify-center rounded-full border-2 bg-white text-xs font-bold",
                done ? "border-ink bg-ink text-white" : current ? "border-ink text-ink" : "border-line text-ink-tertiary",
              )}
            >
              {done ? <Check className="size-4" aria-label="측정 완료" /> : index + 1}
            </span>
            <span className={cn("text-xs", done || current ? "font-bold text-ink" : "text-ink-tertiary")}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Stepper({ id, value, onChange }: { id: MeasureKey; value: number; onChange: (value: number) => void }) {
  const meta = MEASURES[id];
  const button = "ds-press flex size-12 shrink-0 items-center justify-center rounded-full bg-subtle disabled:opacity-40";
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={button}
        aria-label={`${meta.label} ${meta.step}${meta.unit} 줄이기`}
        disabled={value <= meta.min}
        onClick={() => onChange(Math.max(meta.min, value - meta.step))}
      >
        <Minus className="size-5" aria-hidden />
      </button>
      <output className="w-16 text-center text-lg font-bold tabular-nums" aria-label={meta.label}>
        {value}
        <span className="ml-0.5 text-xs font-semibold text-ink-tertiary">{meta.unit}</span>
      </output>
      <button
        type="button"
        className={button}
        aria-label={`${meta.label} ${meta.step}${meta.unit} 늘리기`}
        disabled={value >= meta.max}
        onClick={() => onChange(Math.min(meta.max, value + meta.step))}
      >
        <Plus className="size-5" aria-hidden />
      </button>
    </div>
  );
}

function SafetyNotice({ signal, last }: { signal: SafetySignal; last: boolean }) {
  return (
    <div role="status">
      {signal ? (
        <p className="flex gap-2 rounded-xl bg-[var(--ds-danger-subtle)] px-4 py-3 text-sm font-semibold text-[var(--ds-danger)]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {signal === "jump"
            ? "지난번보다 불편감이 많이 올랐어요. 다음 단계로 넘기기 전에 이유를 먼저 확인해 주세요."
            : last
              ? "불편감이 높아요. 운동을 멈추고 의료기관 진료를 권해 주세요."
              : "불편감이 높아 다음 4주를 시작하지 않아요. 운동을 멈추고 의료기관 진료를 권해 주세요."}
        </p>
      ) : null}
    </div>
  );
}

function MeasureStep({
  checkpoint,
  onSave,
}: {
  checkpoint: number;
  onSave: (values: MeasureValues, decision: ProgramDecision) => void;
}) {
  const { values, previous, signal, setValue } = useMeasureForm(checkpoint);
  const last = checkpoint === CHECKPOINT_WEEKS.length - 1;
  const choosing = checkpoint > 0 && !last;
  const blocked = signal === "stop" && !last;
  // 화면에서 파란 버튼은 하나만. 불편감이 크게 올랐으면 '4주 더'를 앞세운다.
  const advanceClass = signal === "jump" ? "ds-btn-secondary" : "ds-btn-primary";
  const holdClass = signal === "jump" ? "ds-btn-primary" : "ds-btn-secondary";

  return (
    <section className="space-y-4" aria-labelledby="program-step">
      <div>
        <h2 id="program-step" className="text-xl font-bold">
          {checkpoint === 0 ? "시작하기 전에 재요" : `${CHECKPOINT_WEEKS[checkpoint]}주차, 다시 재요`}
        </h2>
        <p className="mt-1 text-sm text-ink-tertiary">
          {checkpoint === 0 ? "샘플 값이 들어 있어요. 숫자를 바꿔 보세요." : "지난번과 비교해 보여 줘요. 샘플 값은 바꿔도 돼요."}
        </p>
      </div>

      <ul className="ds-card divide-y divide-line px-4">
        {MEASURE_KEYS.map((key) => {
          const change = previous ? compareMeasure(key, previous[key], values[key]) : null;
          return (
            <li key={key} className="flex items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="text-[15px] font-bold">{MEASURES[key].label}</p>
                {change ? (
                  <p className={cn("text-xs font-semibold", TONE_CLASS[change.tone])}>{change.text}</p>
                ) : (
                  <p className="text-xs text-ink-tertiary">{MEASURES[key].hint}</p>
                )}
              </div>
              <Stepper id={key} value={values[key]} onChange={(value) => setValue(key, value)} />
            </li>
          );
        })}
      </ul>

      <SafetyNotice signal={signal} last={last} />

      {choosing ? (
        <div className="space-y-2">
          <p className="text-sm font-bold">다음 4주는 원장님이 정해요</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className={cn(advanceClass, "min-h-14")} disabled={blocked} onClick={() => onSave(values, "advance")}>
              다음 단계로 넘어가기
            </button>
            <button type="button" className={cn(holdClass, "min-h-14")} disabled={blocked} onClick={() => onSave(values, "hold")}>
              지금 운동 4주 더 하기
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="ds-btn-primary min-h-14 w-full" disabled={blocked} onClick={() => onSave(values, "advance")}>
          {last ? "12주 리포트 보기" : "첫 4주 시작하기"}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
    </section>
  );
}

function PhaseStep({ phase, onFinish }: { phase: number; onFinish: () => void }) {
  const { level, held, weeks, memberPath } = useProgramPhase(phase);
  const firstWeek = phase * PHASE_WEEKS + 1;
  const nextWeek = CHECKPOINT_WEEKS[phase + 1];

  return (
    <section className="space-y-4" aria-labelledby="program-step">
      <div>
        <p className="ds-eyebrow tabular-nums">
          {firstWeek}~{nextWeek}주차
        </p>
        <h2 id="program-step" className="text-xl font-bold">
          {level.name} 단계{held ? " (4주 더)" : ""}
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">{level.goal}</p>
      </div>

      <div className="ds-card p-4">
        <h3 className="text-sm font-bold">집에서 할 운동 · 주 {SESSIONS_PER_WEEK}회</h3>
        <ul className="mt-2 divide-y divide-line">
          {level.items.map((item) => (
            <li key={item.name} className="flex justify-between gap-3 py-3 text-[15px]">
              <span className="font-semibold">{item.name}</span>
              <span className="shrink-0 text-ink-tertiary tabular-nums">
                {item.sets}세트 × {item.reps}
              </span>
            </li>
          ))}
        </ul>
        <Link href={memberPath} className="ds-btn-secondary mt-2 w-full text-sm">
          <Smartphone className="size-4" aria-hidden />
          회원 화면으로 보기
        </Link>
      </div>

      <div className="ds-panel p-4">
        <h3 className="text-sm font-bold">
          숙제 기록 <span className="font-medium text-ink-tertiary">· 샘플</span>
        </h3>
        <ul className="mt-3 grid grid-cols-4 gap-2 text-center">
          {weeks.map(({ week, done }) => (
            <li key={week} className="rounded-xl bg-white py-3">
              <p className="text-xs text-ink-tertiary">{week}주</p>
              <p className="text-[15px] font-bold tabular-nums">
                {done}/{SESSIONS_PER_WEEK}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <button type="button" className="ds-btn-primary min-h-14 w-full" onClick={onFinish}>
        4주 지났다고 하고 {nextWeek}주차 재기
        <ArrowRight className="size-4" aria-hidden />
      </button>
    </section>
  );
}

function ReportStep({ onRestart }: { onRestart: () => void }) {
  const { records, report, measure, setMeasure } = useProgramReport();
  if (!report) return null;

  const today = kstDateOf(new Date());
  const dateOf = (week: number) => addDays(today, (week - 12) * 7);
  const meta = MEASURES[measure];
  const points = records.map((record, index) => ({ date: dateOf(CHECKPOINT_WEEKS[index]), value: record.values[measure] }));
  const peak = Math.max(...points.map((point) => point.value));
  const yMax = measure === "discomfort" ? 10 : Math.max(10, Math.ceil(peak / 10) * 10);

  return (
    <section className="space-y-4" aria-labelledby="program-step">
      <div>
        <p className="ds-eyebrow">12주 리포트 · 샘플 회원</p>
        <h2 id="program-step" className="text-xl font-bold">
          {PROGRAM_MEMBER_NAME}님의 12주
        </h2>
        <p className="mt-1 text-sm text-ink-secondary tabular-nums">
          숙제 {report.planned}번 중 {report.done}번을 했어요.
        </p>
      </div>

      <div className="ds-card p-4">
        <div className="grid gap-2" role="group" aria-label="그래프로 볼 항목">
          {report.changes.map((change) => (
            <button
              key={change.key}
              type="button"
              aria-pressed={measure === change.key}
              onClick={() => setMeasure(change.key)}
              className={cn(
                "ds-press flex min-h-14 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left",
                measure === change.key ? "border-ink" : "border-line",
              )}
            >
              <span>
                <span className="block text-sm font-bold">{MEASURES[change.key].label}</span>
                <span className={cn("block text-xs font-semibold", TONE_CLASS[change.tone])}>{change.text}</span>
              </span>
              <span className="shrink-0 text-base font-bold tabular-nums">
                {change.from} → {change.to}
                <span className="ml-0.5 text-xs font-semibold text-ink-tertiary">{MEASURES[change.key].unit}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-4">
          <LineChart
            series={[{ key: measure, label: meta.label, points, tone: "brand" }]}
            from={dateOf(0)}
            to={today}
            yMax={yMax}
            valueSuffix={meta.unit}
            ariaLabel={`${meta.label} 12주 변화: ${points.map((point) => `${point.value}${meta.unit}`).join(", ")}`}
          />
        </div>
      </div>

      <div className="ds-panel p-4">
        <h3 className="text-sm font-bold">재등록 상담, 이렇게 시작해요</h3>
        <p className="mt-1 text-[15px] text-ink-secondary">{report.talk}</p>
      </div>

      <button type="button" className="ds-btn-secondary min-h-14 w-full" onClick={onRestart}>
        <RotateCcw className="size-4" aria-hidden />
        처음부터 다시 해 보기
      </button>
    </section>
  );
}

export function DemoProgramScreen() {
  const { program, view, measured, save, finish, back, restart } = useDemoProgram();

  return (
    <div className="mx-auto max-w-[560px] space-y-6">
      <header className="space-y-4">
        <div className="flex items-center gap-1">
          {program.step > 0 ? (
            <button
              type="button"
              onClick={back}
              aria-label="이전 단계로"
              className="ds-press -ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-subtle"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </button>
          ) : null}
          <div>
            <p className="ds-eyebrow">{PROGRAM_MEMBER_NAME}님 · 샘플</p>
            <h1 className="text-2xl font-bold tracking-tight">{PROGRAM_TITLE}</h1>
          </div>
        </div>
        <Timeline measured={measured} />
      </header>

      {view.kind === "measure" ? <MeasureStep key={view.checkpoint} checkpoint={view.checkpoint} onSave={save} /> : null}
      {view.kind === "phase" ? <PhaseStep phase={view.phase} onFinish={finish} /> : null}
      {view.kind === "report" ? <ReportStep onRestart={restart} /> : null}

      <p className="text-xs text-ink-tertiary">시연용 예시 프로그램이에요. 진단이나 치료를 대신하지 않아요.</p>
    </div>
  );
}
