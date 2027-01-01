"use client";

import { AnimatePresence, motion } from "motion/react";
import { BellRing, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { CreateLessonSheet, type CreateLessonValues, type SchedulableMember } from "@/components/schedules/CreateLessonSheet";
import { LessonDetailSheet, lessonDateLabel } from "@/components/schedules/LessonDetailSheet";
import { DayAgenda } from "@/components/schedules/DayAgenda";
import { ScheduleCalendar } from "@/components/schedules/ScheduleCalendar";
import { groupLessonsByDate } from "@/lib/schedule-agenda";
import { BADGE_META, formatTime } from "@/lib/schedule-display";
import { copyToClipboard, vibrate } from "@/lib/kakao-share";
import {
  addDays,
  kstDateOf,
  mondayOf,
  weekdayIndexOf,
  type LessonBlock,
  type ScheduleMutationResult,
} from "@/lib/schedule-schemas";
import { cn } from "@/lib/utils";
import { PAGE_TRANSITION } from "@/lib/motion";

import { DemoAssignLayer, type DemoAssignTarget } from "./DemoAssignLayer";
import { useDemo } from "./DemoProvider";
import { LessonLoopSheet } from "@/components/schedules/LessonLoopSheet";
import { ExerciseTempoTags } from "./ExerciseTempoTags";
import { ReviewQueueSection } from "@/components/review/ReviewQueueSection";
import { UrgentBanner } from "@/components/dashboard/UrgentBanner";
import { useDemoLoop } from "@/lib/demo-loop";
import {
  formatDiscomfortEntryTag,
  formatDiscomfortOpeningLine,
  maxDiscomfortSymptom,
  pickTopDiscomfortEntry,
} from "@/lib/discomfort/body-maps";
import { DEMO_MEMBER_SEEDS, demoUuid } from "@/lib/demo-seed";
import { alertSeverity, type LoopExerciseOption } from "@/lib/loop-types";
import { useIsDesktop, useNow } from "./useDemoView";

const BRIEFING_LEAD_MINUTES = 10;

type DemoSheet =
  | { kind: "none" }
  | { kind: "create"; date: string; minute: number }
  | { kind: "detail"; lessonId: string };

function formatLeadTime(minutes: number): string {
  if (minutes < 60) return `${minutes}분 뒤`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}시간 뒤` : `${hours}시간 ${rest}분 뒤`;
}

function monthTitle(date: string): string {
  return `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`;
}

function lessonLabel(lesson: LessonBlock): string {
  return `${lessonDateLabel(lesson.startsAt)} ${formatTime(lesson.startsAt)} 수업`;
}

function showFailure(result: ScheduleMutationResult<unknown>): boolean {
  if (result.ok) return false;
  vibrate([30, 40, 30]);
  toast.error(result.message);
  return true;
}

/** 첫 진입 요일: 이번 주면 오늘, 아니면 월요일 (프로덕션과 동일 규칙) */
function initialDayIndex(weekStart: string, now: Date): number {
  const isThisWeek = mondayOf(now) === weekStart;
  return isThisWeek ? weekdayIndexOf(kstDateOf(now)) : 0;
}

export function DemoScheduleScreen() {
  const demo = useDemo();
  const demoLoop = useDemoLoop();
  const isDesktop = useIsDesktop();
  const now = useNow();
  const { weekStart, board } = demo;

  const [dayState, setDayState] = useState<{ weekStart: string; index: number }>(() => ({
    weekStart,
    index: initialDayIndex(weekStart, now),
  }));
  // 주가 바뀌면 렌더 중 이전 값 비교로 요일을 맞춘다 (effect 미사용).
  if (dayState.weekStart !== weekStart) {
    setDayState({ weekStart, index: initialDayIndex(weekStart, now) });
  }
  const activeDayIndex = dayState.index;
  const setActiveDayIndex = useCallback(
    (index: number) => setDayState((current) => ({ ...current, index: Math.min(6, Math.max(0, index)) })),
    [],
  );

  const [sheet, setSheet] = useState<DemoSheet>({ kind: "none" });
  const [assignTarget, setAssignTarget] = useState<DemoAssignTarget | null>(null);
  const [loopTarget, setLoopTarget] = useState<LessonBlock | null>(null);
  const closeSheet = () => setSheet({ kind: "none" });

  const lessons = board.lessons;
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const selectedDate = weekDays[Math.min(activeDayIndex, 6)];
  const lessonsByDate = useMemo(() => groupLessonsByDate(lessons), [lessons]);

  const memberOptions = useMemo<SchedulableMember[]>(
    () =>
      demo.members.map((member) => ({
        id: member.id,
        name: member.name,
        packageRemaining: member.package_remaining,
      })),
    [demo.members],
  );

  const detailLesson = sheet.kind === "detail" ? lessons.find((lesson) => lesson.id === sheet.lessonId) ?? null : null;
  const briefing = useMemo(() => {
    if (!detailLesson) return { status: "loading" } as const;
    const base = demo.getBriefing(detailLesson.memberId);
    if (base.status !== "success") return base;
    const liveWorkout = demoLoop.workouts.find(
      (workout) =>
        workout.memberName === detailLesson.memberName &&
        workout.discomfortReport &&
        workout.discomfortReport.entries.length > 0,
    );
    if (!liveWorkout?.discomfortReport) return base;
    const topSymptom = maxDiscomfortSymptom(liveWorkout.discomfortReport);
    const nextRisk =
      topSymptom === "tingle"
        ? ("Danger" as const)
        : topSymptom === "sharp" && base.data.risk === "Safe"
          ? ("Caution" as const)
          : base.data.risk;
    const nextReasons =
      topSymptom === "tingle"
        ? ["불편 부위 체크 · 찌릿·저림 (운동 중단 후 전문가/병원 확인 권장)"]
        : topSymptom === "sharp"
          ? ["불편 부위 체크 · 시큰·걸림 (관절 부하 주의)"]
          : base.data.riskReasons;
    return {
      status: "success" as const,
      data: {
        ...base.data,
        risk: nextRisk,
        riskReasons: nextReasons,
        basedOnFeedbackAt: liveWorkout.createdAt,
        checkpoint: {
          ...base.data.checkpoint,
          memoSummary: liveWorkout.note ?? base.data.checkpoint.memoSummary,
          discomfortReport: liveWorkout.discomfortReport,
        },
        mentalCare: {
          opening: formatDiscomfortOpeningLine(detailLesson.memberName, liveWorkout.discomfortReport),
        },
      },
    };
  }, [demo, demoLoop.workouts, detailLesson]);

  const demoUrgentBanner = useMemo<{ tone: "danger" | "warning"; href: string; message: string } | null>(() => {
    const activeWorkouts = demoLoop.workouts.filter((w) => !w.reviewed || w.alerts.some((a) => !a.ackedAt));
    const dangerWorkout = activeWorkouts.find(
      (w) =>
        maxDiscomfortSymptom(w.discomfortReport) === "tingle" ||
        w.alerts.some((a) => !a.ackedAt && alertSeverity(a.reason) === "danger"),
    );
    const warningWorkout = activeWorkouts.find(
      (w) =>
        maxDiscomfortSymptom(w.discomfortReport) === "sharp" ||
        w.alerts.some((a) => !a.ackedAt && alertSeverity(a.reason) === "warning"),
    );
    const target = dangerWorkout ?? warningWorkout;
    if (!target) return null;
    const matchedMember =
      demo.members.find((member) => member.name === target.memberName) ?? demo.members[0];
    const href = matchedMember ? `/demo/members/${matchedMember.id}` : "/demo/members";
    const top = target.discomfortReport ? pickTopDiscomfortEntry(target.discomfortReport.entries) : null;
    if (dangerWorkout) {
      return {
        tone: "danger",
        href,
        message: top
          ? `${target.memberName}님 · ${formatDiscomfortEntryTag(top)} (운동 중단 후 전문가/병원 확인 권장)`
          : `${target.memberName}님 · 확인이 필요한 불편 기록이 도착했어요`,
      };
    }
    return {
      tone: "warning",
      href,
      message: top
        ? `${target.memberName}님 · ${formatDiscomfortEntryTag(top)} 주의 확인`
        : `${target.memberName}님 · 시큰·걸림 주의 기록이 있어요`,
    };
  }, [demo.members, demoLoop.workouts]);

  // 다음 수업 (오늘, 아직 끝나지 않은 예정 수업) — 프로덕션과 동일 규칙
  const nextLesson = useMemo(() => {
    const nowMs = now.getTime();
    return (
      lessons.find(
        (lesson) =>
          lesson.status === "scheduled" &&
          !lesson.pending &&
          Date.parse(lesson.endsAt) > nowMs &&
          kstDateOf(lesson.startsAt) === kstDateOf(now),
      ) ?? null
    );
  }, [lessons, now]);
  const minutesToNext = nextLesson ? Math.round((Date.parse(nextLesson.startsAt) - now.getTime()) / 60_000) : null;
  const isImminent = minutesToNext !== null && minutesToNext <= BRIEFING_LEAD_MINUTES;
  const isThisWeek = mondayOf(now) === weekStart;

  const openAssignFor = (lesson: LessonBlock) => {
    setSheet({ kind: "none" });
    setAssignTarget({ memberId: lesson.memberId, lessonId: lesson.id, label: lessonLabel(lesson) });
  };

  const revertCompletion = async (lessonId: string) => {
    const result = await demo.revertCompletion(lessonId);
    if (showFailure(result)) return;
    toast.success("완료를 되돌렸어요. 회차도 복원했어요");
  };

  const handleComplete = async (lesson: LessonBlock) => {
    vibrate(10);
    setLoopTarget(lesson);
  };

  const demoLoopOptions = (memberName: string): LoopExerciseOption[] => {
    const seed = DEMO_MEMBER_SEEDS.find((member) => member.name === memberName);
    const options: LoopExerciseOption[] = (seed?.lastHomework.items ?? []).map((item, index) => ({
      exerciseId: demoUuid("b", index + 1),
      name: item.name,
      measureUnit: null,
      isAssessment: false,
      lastDone: true,
      lastPainScore: null,
    }));
    options.push({
      exerciseId: demoUuid("c", 1),
      name: "무릎 굽힘 ROM",
      measureUnit: "°",
      isAssessment: true,
      lastDone: false,
      lastPainScore: null,
    });
    return options;
  };

  /** 지난 숙제의 세트·횟수를 그대로 숙제 기본값으로 쓴다(음성 코치 체험 링크에 그대로 실린다). */
  const demoLoopAmounts = (memberName: string): Record<string, { sets: number; reps: string }> => {
    const seed = DEMO_MEMBER_SEEDS.find((member) => member.name === memberName);
    return Object.fromEntries(
      (seed?.lastHomework.items ?? []).map((item, index) => [demoUuid("b", index + 1), { sets: item.sets, reps: item.reps }]),
    );
  };

  const setStatus = async (lessonId: string, status: "scheduled" | "no_show" | "cancelled") => {
    if (status === "cancelled") closeSheet();
    const result = await demo.setLessonStatus({ lessonId, status });
    if (showFailure(result)) return;
    vibrate(15);
    if (status === "cancelled") {
      toast.success("수업을 취소했어요", {
        action: { label: "되돌리기", onClick: () => void setStatus(lessonId, "scheduled") },
        duration: 6000,
      });
    } else if (status === "no_show") {
      toast.success("노쇼로 기록했어요 (회차 차감 없음)");
    }
  };

  const reschedule = async (lessonId: string, startsAt: string, durationMin: number) => {
    const result = await demo.rescheduleLesson({ lessonId, startsAt, durationMin });
    if (showFailure(result)) return;
    vibrate(15);
    toast.success("시간을 변경했어요");
  };

  const createLessons = async (values: CreateLessonValues) => {
    closeSheet();
    const result = await demo.createLessons({
      seriesId: values.seriesId,
      memberId: values.memberId,
      startsAt: values.startsAt,
      durationMin: values.durationMin,
      repeatWeeks: values.repeatWeeks,
    });
    if (showFailure(result) || !result.ok) return;
    vibrate(20);
    toast.success(
      values.repeatWeeks > 0
        ? `${values.memberName}님 ${result.data.lessonIds.length}회 예약했어요`
        : `${values.memberName}님 수업을 예약했어요`,
    );
  };

  const handleRemind = (lesson: LessonBlock) => {
    const text = `${lesson.memberName}님, ${lessonDateLabel(lesson.startsAt)} ${formatTime(lesson.startsAt)} 수업 잊지 마세요 🙂\n지난 숙제 하시면서 불편했던 점이 있으면 수업 때 꼭 말씀해 주세요!`;
    vibrate(12);
    void copyToClipboard(text).then((ok) =>
      ok ? toast.success("리마인드 문구를 복사했어요 (체험 모드: 전송되지 않음)") : toast.error("복사에 실패했어요"),
    );
  };

  return (
    <div className="space-y-6">
      {demoUrgentBanner && (
        <UrgentBanner
          href={demoUrgentBanner.href}
          message={demoUrgentBanner.message}
          tone={demoUrgentBanner.tone}
        />
      )}

      {/* 3단계: 회원이 /h/demo-token 에서 남긴 기록이 여기에 먼저 보인다 */}
      <ReviewQueueSection mode="demo" />

      <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="ds-eyebrow">스케줄 · 체험</p>
          <h1 className="text-[28px] font-bold tracking-tight tabular-nums">{monthTitle(selectedDate)}</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={demo.goPrevWeek}
            aria-label="지난 주"
            className="flex size-11 items-center justify-center rounded-full bg-subtle transition-transform active:scale-[0.98]"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={demo.goThisWeek}
            aria-pressed={isThisWeek}
            className="h-11 rounded-full bg-subtle px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
          >
            이번 주
          </button>
          <button
            type="button"
            onClick={demo.goNextWeek}
            aria-label="다음 주"
            className="flex size-11 items-center justify-center rounded-full bg-subtle transition-transform active:scale-[0.98]"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </header>

      {/* 다음 수업 카드 (10분 전부터 강조) */}
      <AnimatePresence initial={false}>
        {nextLesson && (
          <motion.button
            key={nextLesson.id}
            type="button"
            layout
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={PAGE_TRANSITION}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              vibrate(10);
              setSheet({ kind: "detail", lessonId: nextLesson.id });
            }}
            className={cn(
              "flex min-h-16 w-full items-center gap-3 rounded-[var(--ui-radius-md)] border px-4 py-3 text-left ",
              isImminent ? "border-red-200 bg-red-50" : "border-[var(--ui-border)] bg-white",
            )}
          >
            <BellRing
              className={cn("size-5 shrink-0", isImminent ? "text-red-600" : "text-ink")}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-ink-tertiary">
                {minutesToNext !== null && minutesToNext > 0 ? `${formatLeadTime(minutesToNext)} 다음 수업` : "진행 중인 수업"}
              </p>
              <p className="truncate text-base font-bold">
                {formatTime(nextLesson.startsAt)} {nextLesson.memberName}님 · {BADGE_META[nextLesson.badge].label}
              </p>
            </div>
            <span className="shrink-0 rounded-xl bg-ink px-3 py-2 text-xs font-bold text-white">3초 브리핑</span>
          </motion.button>
        )}
      </AnimatePresence>
      {!nextLesson && isThisWeek && (
        <p className="rounded-[var(--ui-radius-md)] border border-dashed border-[var(--ui-border)] bg-white px-4 py-3 text-sm text-ink-tertiary">
          오늘 남은 수업이 없어요. 아무 수업 블록이나 눌러 3초 브리핑을 확인해 보세요.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <ScheduleCalendar
          weeks={[weekDays]}
          monthKey={selectedDate.slice(0, 7)}
          mode="week"
          selectedDate={selectedDate}
          today={kstDateOf(now)}
          lessonsByDate={lessonsByDate}
          showChips={isDesktop}
          onSelectDate={(date) => {
            vibrate(8);
            setActiveDayIndex(weekdayIndexOf(date));
          }}
        />
        <div className="min-w-0 border-t border-line pt-4 lg:border-t-0 lg:pt-0">
          <DayAgenda
            date={selectedDate}
            lessons={lessonsByDate[selectedDate] ?? []}
            now={now}
            onSlotPress={(date, minute) => {
              vibrate(10);
              setSheet({ kind: "create", date, minute });
            }}
            onLessonPress={(lessonId) => {
              vibrate(10);
              setSheet({ kind: "detail", lessonId });
            }}
          />
        </div>
      </div>
      <p className="text-center text-sm text-ink-tertiary">
        {lessons.length === 0
          ? "체험 범위 밖의 주예요. 비어 있는 줄을 누르면 수업을 추가할 수 있어요."
          : "비어 있는 줄을 누르면 수업을 예약하고, 수업을 누르면 브리핑·완료·숙제 출제를 해볼 수 있어요."}
      </p>

      <CreateLessonSheet
        key={sheet.kind === "create" ? `${sheet.date}-${sheet.minute}` : "closed"}
        open={sheet.kind === "create"}
        onOpenChange={(open) => !open && closeSheet()}
        date={sheet.kind === "create" ? sheet.date : weekStart}
        minute={sheet.kind === "create" ? sheet.minute : 600}
        members={memberOptions}
        isSubmitting={false}
        onSubmit={(values) => void createLessons(values)}
      />

      <LessonDetailSheet
        open={sheet.kind === "detail" && detailLesson !== null}
        onOpenChange={(open) => !open && closeSheet()}
        lesson={detailLesson}
        briefing={briefing}
        weekDays={weekDays}
        isBusy={false}
        onComplete={() => detailLesson && void handleComplete(detailLesson)}
        onRevertComplete={() => detailLesson && void revertCompletion(detailLesson.id)}
        onSetStatus={(status) => detailLesson && void setStatus(detailLesson.id, status)}
        onReschedule={(startsAt, durationMin) => detailLesson && void reschedule(detailLesson.id, startsAt, durationMin)}
        onAssignHomework={() => detailLesson && openAssignFor(detailLesson)}
        onRemind={() => detailLesson && handleRemind(detailLesson)}
      />

      <DemoAssignLayer target={assignTarget} onClose={() => setAssignTarget(null)} />

      <LessonLoopSheet
        open={loopTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLoopTarget(null);
        }}
        mode="demo"
        demoOptions={loopTarget ? demoLoopOptions(loopTarget.memberName) : []}
        demoAmounts={loopTarget ? demoLoopAmounts(loopTarget.memberName) : undefined}
        renderExerciseMeta={(name) => <ExerciseTempoTags name={name} size="xs" className="mt-1" />}
        lesson={
          loopTarget
            ? {
                id: loopTarget.id,
                memberId: loopTarget.memberId,
                memberName: loopTarget.memberName,
                startsAt: loopTarget.startsAt,
              }
            : null
        }
        onFinished={() => {
          if (loopTarget) void demo.completeLesson(loopTarget.id);
        }}
      />
      </div>
    </div>
  );
}
