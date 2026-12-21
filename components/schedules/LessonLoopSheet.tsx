"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  completeLessonWithPlanAction,
  getLessonLoopContextAction,
  saveConditionAction,
  searchExercisesAction,
} from "@/app/actions/loop";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { saveDemoPlan } from "@/lib/demo-loop";
import { demoVoicePath, sanitizeDemoPick, type DemoPickItem } from "@/lib/demo-pick";
import { createRequestId } from "@/lib/homework-assignment";
import { vibrate } from "@/lib/kakao-share";
import { copyToClipboard } from "@/lib/kakao-share";
import {
  BODY_PART_LABEL,
  FREQUENCY_LABEL,
  type ClassItemInput,
  type FrequencyKind,
  type LoopExerciseOption,
  type PlanItemInput,
} from "@/lib/loop-types";
import { lessonDateLabel } from "@/components/schedules/LessonDetailSheet";
import { formatTime } from "@/lib/schedule-display";
import { cn } from "@/lib/utils";
import { PAGE_TRANSITION } from "@/lib/motion";

/* ────────────────────────────────────────────────────────────
 * 수업 완료 시트 (3단계 ③)
 *  ① 오늘 한 동작 체크 (지난 수업 동작이 기본)
 *  ② 숙제로 보낼 동작 1~3개 + 주기
 *  ③ 4주 평가 동작 측정값, 몸 상태 메모
 *  → complete_lesson_with_plan 한 번으로 수업 완료·운동 줄·새 플랜을 함께 기록한다.
 *  데모(/demo)에서는 같은 화면이 브라우저 상태에만 반영된다.
 * ──────────────────────────────────────────────────────────── */

const FREQUENCIES: FrequencyKind[] = ["daily", "every_other", "weekly_n"];

const BODY_PART_CHOICES = ["lower_back", "knee", "shoulder", "neck", "hip", "ankle", "foot"] as const;
const CONDITION_KINDS: Array<{ value: "pain" | "post_op" | "rom_limit" | "weakness"; label: string }> = [
  { value: "pain", label: "통증" },
  { value: "rom_limit", label: "가동범위 제한" },
  { value: "weakness", label: "근력 저하" },
  { value: "post_op", label: "수술 후" },
];
const SEVERITIES: Array<{ value: "mild" | "moderate" | "severe"; label: string }> = [
  { value: "mild", label: "가벼움" },
  { value: "moderate", label: "중간" },
  { value: "severe", label: "심함" },
];

export interface LessonLoopTarget {
  id: string;
  memberId: string;
  memberName: string;
  startsAt: string;
}

export function LessonLoopSheet({
  open,
  onOpenChange,
  lesson,
  mode = "live",
  demoOptions,
  onFallback,
  onFinished,
  renderExerciseMeta,
  demoAmounts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lesson: LessonLoopTarget | null;
  mode?: "live" | "demo";
  demoOptions?: LoopExerciseOption[];
  /** 새 RPC가 없는 DB: 기존 수업 완료 + 숙제 출제 화면으로 넘긴다. */
  onFallback?: () => void;
  onFinished?: () => void;
  /** 데모: 동작 이름 아래에 주동근·협동근·템포 태그를 그린다. 실제 앱은 넘기지 않는다. */
  renderExerciseMeta?: (exerciseName: string) => ReactNode;
  /** 데모: 동작별 세트·횟수(지난 숙제 값). 없으면 3세트 10회. 실제 앱은 넘기지 않는다. */
  demoAmounts?: Record<string, { sets: number; reps: string }>;
}) {
  const [loading, setLoading] = useState(mode === "live");
  const [contextSupported, setContextSupported] = useState(true);
  const [options, setOptions] = useState<LoopExerciseOption[]>(mode === "demo" ? demoOptions ?? [] : []);
  const [conditions, setConditions] = useState<
    Array<{ id: string; bodyPartId: string; kind: string; severity: string }>
  >([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [frequency, setFrequency] = useState<FrequencyKind>("daily");
  const [measured, setMeasured] = useState<Record<string, string>>({});
  const [why, setWhy] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [done, setDone] = useState<{ message: string; urlPath: string } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LoopExerciseOption[]>([]);
  const [searching, setSearching] = useState(false);
  // 데모: 카탈로그 검색으로 추가한 동작의 기본 세트·횟수
  const [searchAmounts, setSearchAmounts] = useState<Record<string, { sets: number; reps: string }>>({});
  // 데모: 저장한 숙제(음성 코치 체험 링크용)
  const [donePick, setDonePick] = useState<DemoPickItem[]>([]);

  // 열릴 때마다 초기화
  useEffect(() => {
    if (!open || !lesson) return;
    setDone(null);
    setError(null);
    setUnsupported(false);
    setChecked({});
    setPlanIds([]);
    setMeasured({});
    setFrequency("daily");
    setWhy("오늘 수업에서 한 동작을 집에서 이어서 하는 숙제입니다. 통증 없는 범위에서 천천히 해주세요.");
    setQuery("");
    setResults([]);
    setDonePick([]);
    if (mode === "demo") {
      const demoList = demoOptions ?? [];
      setOptions(demoList);
      setChecked(Object.fromEntries(demoList.filter((option) => option.lastDone).map((option) => [option.exerciseId, true])));
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getLessonLoopContextAction({
      lessonId: lesson.id,
      memberId: lesson.memberId,
      memberName: lesson.memberName,
      startsAt: lesson.startsAt,
    }).then((result) => {
      if (cancelled) return;
      setLoading(false);
      setContextSupported(result.supported);
      setOptions(result.context.options);
      setConditions(result.context.activeConditions);
      const defaults: Record<string, boolean> = {};
      for (const option of result.context.options) {
        if (option.lastDone) defaults[option.exerciseId] = true;
      }
      setChecked(defaults);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lesson?.id, mode]);

  const optionById = useMemo(() => new Map(options.map((option) => [option.exerciseId, option])), [options]);
  const checkedOptions = options.filter((option) => checked[option.exerciseId]);

  const toggleChecked = (id: string) => {
    vibrate(8);
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (!next[id]) setPlanIds((ids) => ids.filter((entry) => entry !== id));
      return next;
    });
  };

  const search = async (value: string) => {
    setQuery(value);
    if (value.trim().length === 0) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      if (mode === "demo") {
        // 데모: 서버를 거치지 않고 운동 카탈로그(master-db: 재활 + 헬스 DB)에서 바로 찾는다.
        const db = await import("@/lib/exercises/master-db");
        const found = db.searchExercises(value.slice(0, 40), { limit: 8 });
        setSearchAmounts((prev) => {
          const next = { ...prev };
          for (const item of found) next[`cat-${item.id}`] = { sets: item.defaults.sets, reps: item.defaults.reps };
          return next;
        });
        setResults(
          found.map((item) => ({
            exerciseId: `cat-${item.id}`,
            name: item.rehab?.name ?? item.nameKo,
            measureUnit: null,
            isAssessment: false,
            lastDone: false,
            lastPainScore: null,
          })),
        );
        return;
      }
      const found = await searchExercisesAction(value);
      setResults(found);
    } finally {
      setSearching(false);
    }
  };

  const addOption = (option: LoopExerciseOption) => {
    vibrate(8);
    setOptions((current) => (current.some((entry) => entry.exerciseId === option.exerciseId) ? current : [...current, option]));
    setChecked((prev) => ({ ...prev, [option.exerciseId]: true }));
    setQuery("");
    setResults([]);
  };

  const togglePlan = (id: string) => {
    vibrate(8);
    setPlanIds((ids) => {
      if (ids.includes(id)) return ids.filter((entry) => entry !== id);
      if (ids.length >= 3) {
        toast("숙제는 3개까지 보낼 수 있어요");
        return ids;
      }
      setChecked((prev) => ({ ...prev, [id]: true }));
      return [...ids, id];
    });
  };

  /** 데모: 동작별 세트·횟수. 음성 코치가 셀 수 있는 형식(10회·30초)으로 맞춘다. */
  const demoAmountOf = (exerciseId: string): { sets: number; reps: string } => {
    const raw = demoAmounts?.[exerciseId] ?? searchAmounts[exerciseId] ?? null;
    const name = optionById.get(exerciseId)?.name ?? "운동";
    const [clean] = raw ? sanitizeDemoPick([{ name, sets: raw.sets, reps: raw.reps }]) : [];
    return clean ? { sets: clean.sets, reps: clean.reps } : { sets: 3, reps: "10회" };
  };

  const submit = async () => {
    if (!lesson || submitting) return;
    setSubmitting(true);
    setError(null);

    const classItems: ClassItemInput[] = checkedOptions.map((option) => {
      const raw = measured[option.exerciseId];
      return {
        exerciseId: option.exerciseId,
        completed: true,
        measuredValue: raw && raw.trim() !== "" ? Number(raw) : null,
      };
    });
    const planItems: PlanItemInput[] = planIds
      .map((id) => optionById.get(id))
      .filter((option): option is LoopExerciseOption => Boolean(option))
      .map((option, index) => ({
        orderIndex: index + 1,
        name: option.name,
        cue: "통증 없는 범위에서 천천히, 호흡을 멈추지 마세요",
        targetSets: mode === "demo" ? demoAmountOf(option.exerciseId).sets : 3,
        targetReps: mode === "demo" ? demoAmountOf(option.exerciseId).reps : "10회",
        exerciseId: option.exerciseId,
        frequencyKind: frequency,
        perWeek: frequency === "weekly_n" ? 3 : null,
        startsOn: null,
      }));

    try {
      if (mode === "demo") {
        saveDemoPlan({
          homeworkId: `demo-hw-${Date.now()}`,
          token: "demo-token",
          why,
          createdAt: new Date().toISOString(),
          memberName: lesson.memberName,
          items: planItems.map((item) => ({
            exerciseId: item.exerciseId ?? "",
            name: item.name,
            targetSets: item.targetSets,
            targetReps: item.targetReps,
            frequencyKind: item.frequencyKind,
          })),
        });
        setDonePick(
          sanitizeDemoPick(planItems.map((item) => ({ name: item.name, sets: item.targetSets, reps: item.targetReps }))),
        );
        setDone({
          message: `${lesson.memberName}님, 오늘 수업 고생하셨습니다.\n\n이번 주 숙제 전달드립니다:\n"${why}"\n\n아래 링크에서 동작 확인하시고, 수업 전까지 편하게 기록 한 줄 남겨주세요.\n(로그인 없이 제출됩니다)\n\n링크: /h/demo-token`,
          urlPath: "/h/demo-token",
        });
        onFinished?.();
        toast.success("수업 완료 · 숙제 플랜을 만들었어요");
        return;
      }

      const result = await completeLessonWithPlanAction({
        lessonId: lesson.id,
        requestId: createRequestId(),
        classItems,
        planItems,
        why: planItems.length > 0 ? why : null,
      });
      if (!result.ok) {
        setError(result.message);
        if (result.reason === "unsupported") setUnsupported(true);
        return;
      }
      onFinished?.();
      if (result.plan) {
        setDone({ message: result.plan.message, urlPath: result.plan.urlPath });
        toast.success("수업 완료 · 숙제 링크를 만들었어요");
      } else {
        toast.success("수업을 완료했어요");
        onOpenChange(false);
      }
    } catch {
      setError("저장하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!lesson) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="mx-auto max-h-[92dvh] w-full max-w-lg rounded-t-[28px] bg-white">
          <SheetTitle className="sr-only">수업 완료</SheetTitle>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] w-full max-w-lg gap-0 overflow-y-auto rounded-t-[28px] bg-white px-0 pb-[max(env(safe-area-inset-bottom),16px)] pt-3"
      >
        <span className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-pressed" aria-hidden />
        <div className="px-6">
          <SheetTitle className="text-[24px] font-bold tracking-tight text-ink">
            {lesson.memberName}님 수업 마무리
          </SheetTitle>
          <SheetDescription className="mt-1 text-[15px] leading-relaxed text-ink-tertiary">
            {lessonDateLabel(lesson.startsAt)} {formatTime(lesson.startsAt)} · 오늘 한 동작과 숙제를 한 번에 기록해요.
          </SheetDescription>
        </div>

        {done ? (
          <div className="mt-5 space-y-3 px-6">
            <p className="rounded-2xl bg-subtle px-4 py-4 text-[15px] leading-relaxed whitespace-pre-line text-ink">
              {done.message}
            </p>
            <button
              type="button"
              onClick={() => {
                void copyToClipboard(done.message).then((ok) =>
                  ok ? toast.success("카톡 문장을 복사했어요") : toast.error("복사하지 못했어요"),
                );
              }}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[15px] font-bold text-white active:scale-[0.98]"
            >
              <Copy className="size-4" aria-hidden />
              카톡 문장 복사
            </button>
            {mode === "demo" && donePick.length > 0 ? (
              <div className="rounded-2xl border border-line px-4 py-3" data-testid="demo-pick-voice-links">
                <p className="text-[14px] font-bold text-ink">고른 운동으로 음성 코치 바로 체험</p>
                <p className="mt-0.5 text-[12px] text-ink-tertiary">
                  {donePick.map((item) => `${item.name} ${item.sets}세트 × ${item.reps}`).join(" · ")}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <a
                    href={demoVoicePath(donePick, { voice: "on" })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center justify-center rounded-xl bg-ink text-[13px] font-bold text-white"
                  >
                    음성 켬
                  </a>
                  <a
                    href={demoVoicePath(donePick, { voice: "off" })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center justify-center rounded-xl bg-subtle text-[13px] font-bold text-ink-secondary"
                  >
                    음성 끔
                  </a>
                  <a
                    href={demoVoicePath(donePick, { voice: "on", quick: true })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center justify-center rounded-xl bg-subtle text-[13px] font-bold text-ink-secondary"
                  >
                    빠른 시연
                  </a>
                </div>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="min-h-12 w-full rounded-xl bg-subtle text-[15px] font-bold text-ink-secondary active:scale-[0.98]"
            >
              닫기
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-5 px-6">
            {loading ? (
              <div className="space-y-2" aria-busy="true">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="h-14 rounded-2xl bg-subtle motion-safe:animate-pulse" />
                ))}
              </div>
            ) : options.length === 0 ? (
              <p className="rounded-2xl bg-subtle px-4 py-4 text-[14px] leading-relaxed text-ink-secondary">
                지난 수업·숙제에 동작 기록이 없어요. 이번 수업에서 한 동작을 아래에서 골라 주세요.
              </p>
            ) : (
              <section aria-label="오늘 한 동작">
                <h3 className="text-[15px] font-bold text-ink">오늘 한 동작</h3>
                <p className="mt-0.5 text-[13px] text-ink-tertiary">지난 수업 동작을 기본으로 체크했어요. 오늘 한 것만 남겨 주세요.</p>
                <ul className="mt-2 divide-y divide-line">
                  {options.map((option) => {
                    const isChecked = Boolean(checked[option.exerciseId]);
                    const inPlan = planIds.includes(option.exerciseId);
                    return (
                      <li key={option.exerciseId} className="flex items-center gap-3 py-2">
                        <button
                          type="button"
                          aria-pressed={isChecked}
                          onClick={() => toggleChecked(option.exerciseId)}
                          className={cn(
                            "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left",
                            isChecked ? "text-ink" : "text-ink-tertiary",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-md border-2",
                              isChecked ? "border-ink bg-ink text-white" : "border-[#C9CDD2]",
                            )}
                            aria-hidden
                          >
                            {isChecked ? <Check className="size-3.5" /> : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[15px] font-semibold">{option.name}</span>
                            {option.isAssessment && (
                              <span className="block text-[11px] font-bold text-[#2563EB]">4주 평가 동작</span>
                            )}
                            {renderExerciseMeta?.(option.name)}
                            {mode === "demo" && inPlan ? (
                              <span className="mt-0.5 block text-[12px] font-bold text-[#2563EB]">
                                숙제 {demoAmountOf(option.exerciseId).sets}세트 × {demoAmountOf(option.exerciseId).reps}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={inPlan}
                          onClick={() => togglePlan(option.exerciseId)}
                          className={cn(
                            "min-h-11 shrink-0 rounded-full px-3 text-[12px] font-bold",
                            inPlan ? "bg-white text-[#2563EB] ring-2 ring-[#2563EB]" : "bg-subtle text-ink-secondary",
                          )}
                        >
                          {inPlan ? "숙제로 보냄" : "숙제로"}
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {(mode === "live" || mode === "demo") && (
                  <div className="mt-2">
                    <input
                      value={query}
                      onChange={(event) => void search(event.target.value)}
                      placeholder={mode === "demo" ? "운동 카탈로그에서 검색해서 추가 (예: 플랭크, 런지)" : "동작 이름으로 검색해서 추가"}
                      aria-label="동작 검색"
                      className="h-12 w-full rounded-xl border border-line px-3 text-[14px]"
                    />
                    {searching && <p className="mt-1 text-[12px] text-ink-tertiary">찾는 중…</p>}
                    {results.length > 0 && (
                      <ul className="mt-1 overflow-hidden rounded-xl border border-line">
                        {results.map((option) => (
                          <li key={option.exerciseId}>
                            <button
                              type="button"
                              onClick={() => addOption(option)}
                              className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-[14px] font-medium active:bg-subtle"
                            >
                              <span className="truncate">{option.name}</span>
                              <span className="shrink-0 text-[12px] font-bold text-[#2563EB]">추가</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!searching && query.trim().length > 0 && results.length === 0 && (
                      <p className="mt-1 text-[12px] text-ink-tertiary">검색 결과가 없어요. 운동 DB에 있는 이름으로 찾아보세요.</p>
                    )}
                  </div>
                )}
              </section>
            )}

            {checkedOptions.some((option) => option.isAssessment) && (
              <section aria-label="4주 평가 측정값" className="rounded-2xl bg-subtle px-4 py-3">
                <h3 className="text-[14px] font-bold text-ink">4주 평가 측정값</h3>
                <div className="mt-2 space-y-2">
                  {checkedOptions
                    .filter((option) => option.isAssessment)
                    .map((option) => (
                      <label key={option.exerciseId} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-secondary">
                          {option.name}
                        </span>
                        <input
                          inputMode="decimal"
                          value={measured[option.exerciseId] ?? ""}
                          onChange={(event) =>
                            setMeasured((prev) => ({ ...prev, [option.exerciseId]: event.target.value }))
                          }
                          placeholder="측정값"
                          className="h-11 w-24 rounded-xl border border-line bg-white px-3 text-right text-[15px] tabular-nums"
                        />
                        <span className="w-8 text-[12px] text-ink-tertiary">{option.measureUnit ?? ""}</span>
                      </label>
                    ))}
                </div>
              </section>
            )}

            {planIds.length > 0 && (
              <section aria-label="숙제 주기" className="rounded-2xl bg-subtle px-4 py-3">
                <h3 className="text-[14px] font-bold text-ink">숙제 주기</h3>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {FREQUENCIES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={frequency === value}
                      onClick={() => {
                        vibrate(8);
                        setFrequency(value);
                      }}
                      className={cn(
                        "min-h-11 rounded-xl text-[13px] font-bold transition-transform active:scale-[0.97]",
                        frequency === value ? "bg-ink text-white" : "bg-white text-ink-secondary",
                      )}
                    >
                      {FREQUENCY_LABEL[value]}
                    </button>
                  ))}
                </div>
                <textarea
                  value={why}
                  onChange={(event) => setWhy(event.target.value)}
                  rows={3}
                  maxLength={400}
                  className="mt-2 w-full resize-none rounded-xl border border-line bg-white px-3 py-2 text-[13px] leading-relaxed"
                  aria-label="숙제 설명"
                />
              </section>
            )}

            {mode === "live" && (
              <ConditionNote
                memberId={lesson.memberId}
                active={conditions}
                onSaved={() => {
                  void getLessonLoopContextAction({
                    lessonId: lesson.id,
                    memberId: lesson.memberId,
                    memberName: lesson.memberName,
                    startsAt: lesson.startsAt,
                  }).then((result) => setConditions(result.context.activeConditions));
                }}
              />
            )}

            {error && (
              <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-[14px] font-medium leading-relaxed text-rose-700">
                {error}
              </p>
            )}

            {unsupported || !contextSupported ? (
              <div className="space-y-2">
                <p className="rounded-xl bg-subtle px-4 py-3 text-[13px] leading-relaxed text-ink-secondary">
                  서버에 데이터 v2(운동 루프) 표가 아직 적용되지 않아 이 화면으로는 기록할 수 없어요. 지금은 기존
                  방식(수업 완료 → 숙제 출제)으로 이어서 진행해 주세요.
                </p>
                {onFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onFallback();
                    }}
                    className="min-h-12 w-full rounded-xl bg-ink text-[14px] font-bold text-white active:scale-[0.98]"
                  >
                    기존 방식으로 수업 완료하고 숙제 내기
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={submitting || checkedOptions.length === 0}
                  onClick={() => void submit()}
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--ui-accent)] text-[17px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
                >
                  {submitting ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
                  {submitting
                    ? "기록하는 중…"
                    : planIds.length > 0
                      ? `수업 완료 · 숙제 ${planIds.length}개 보내기`
                      : "수업만 완료"}
                </button>
                <p className="text-center text-[12px] text-ink-tertiary">
                  {planIds.length === 0
                    ? "숙제로 보낼 동작을 고르면 카톡 문장과 링크를 만들어 드려요."
                    : "수업 기록·숙제 플랜·이전 플랜 종료가 한 번에 저장돼요."}
                </p>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ── 몸 상태 메모 (민감정보: 원장만 봄) ─────────────────────── */

function ConditionNote({
  memberId,
  active,
  onSaved,
}: {
  memberId: string;
  active: Array<{ id: string; bodyPartId: string; kind: string; severity: string }>;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [bodyPart, setBodyPart] = useState<string>("lower_back");
  const [kind, setKind] = useState<"pain" | "rom_limit" | "weakness" | "post_op">("pain");
  const [severity, setSeverity] = useState<"mild" | "moderate" | "severe">("mild");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const result = await saveConditionAction({
      memberId,
      bodyPartId: bodyPart,
      conditionKind: kind,
      severity,
      side: null,
      startedOn: null,
      requestId: createRequestId(),
    });
    setSaving(false);
    if (result.ok) {
      toast.success("몸 상태를 기록했어요");
      setOpen(false);
      onSaved();
    } else {
      toast.error(result.message);
    }
  };

  return (
    <section aria-label="회원 몸 상태" className="rounded-2xl bg-subtle px-4 py-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-[14px] font-bold text-ink">회원 몸 상태 (원장님만 보여요)</span>
        <ChevronDown className={cn("size-4 text-ink-tertiary transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {active.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-1.5">
          {active.map((condition) => (
            <span key={condition.id} className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-ink-secondary">
              {BODY_PART_LABEL[condition.bodyPartId] ?? condition.bodyPartId} · {condition.kind} · {condition.severity}
            </span>
          ))}
        </p>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={PAGE_TRANSITION}
            className="mt-2 space-y-2"
          >
            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={bodyPart}
                onChange={(event) => setBodyPart(event.target.value)}
                aria-label="부위"
                className="h-11 rounded-xl border border-line bg-white px-2 text-[13px]"
              >
                {BODY_PART_CHOICES.map((part) => (
                  <option key={part} value={part}>
                    {BODY_PART_LABEL[part]}
                  </option>
                ))}
              </select>
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
                aria-label="종류"
                className="h-11 rounded-xl border border-line bg-white px-2 text-[13px]"
              >
                {CONDITION_KINDS.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value as typeof severity)}
                aria-label="정도"
                className="h-11 rounded-xl border border-line bg-white px-2 text-[13px]"
              >
                {SEVERITIES.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="min-h-11 w-full rounded-xl bg-ink text-[13px] font-bold text-white active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "기록 중…" : "몸 상태 기록"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
