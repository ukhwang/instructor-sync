"use client";

import { motion, useReducedMotion } from "motion/react";
import { Check, ChevronRight, Loader2, Plus } from "lucide-react";

import { MemberAvatar } from "@/components/design/MemberAvatar";
import { listContainerVariants, listItemVariants } from "@/lib/motion";
import { agendaDateLabel, buildAgendaRows, minuteLabel, type AgendaRow } from "@/lib/schedule-agenda";
import { BADGE_META, formatTime } from "@/lib/schedule-display";
import { BUSINESS_START_HOUR_KST, kstDateOf, type LessonBlock } from "@/lib/schedule-schemas";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 고른 날의 수업 목록 (D-1 오늘 화면과 같은 모양).
 * 빈 시간은 "비어 있음" 한 줄로 접고, 누르면 그 시각으로 예약 시트를 연다.
 * ──────────────────────────────────────────────────────────── */

export interface DayAgendaProps {
  date: string;
  lessons: LessonBlock[];
  now: Date;
  isRefreshing?: boolean;
  onSlotPress: (date: string, minute: number) => void;
  onLessonPress: (lessonId: string) => void;
}

function lessonStatusLine(lesson: LessonBlock): { text: string; tone: "muted" | "danger" | "default" } {
  if (lesson.status === "completed") return { text: `수업 완료${lesson.homeworkSummary ? ` · ${lesson.homeworkSummary}` : ""}`, tone: "muted" };
  if (lesson.status === "no_show") return { text: "노쇼", tone: "muted" };
  if (lesson.badge === "pain") return { text: lesson.homeworkSummary || BADGE_META.pain.label, tone: "danger" };
  return { text: lesson.homeworkSummary || BADGE_META[lesson.badge].label, tone: "default" };
}

export function DayAgenda({ date, lessons, now, isRefreshing = false, onSlotPress, onLessonPress }: DayAgendaProps) {
  const reduceMotion = useReducedMotion();
  const rows = buildAgendaRows(date, lessons, now);
  const lessonCount = rows.filter((row) => row.kind === "lesson").length;
  const firstGap = rows.find((row): row is Extract<AgendaRow, { kind: "gap" }> => row.kind === "gap");
  const isPast = date < kstDateOf(now);

  return (
    <section aria-label={`${agendaDateLabel(date)} 수업`} className="space-y-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink-secondary">
          {agendaDateLabel(date)} <span className="text-ink-tertiary">· 수업 {lessonCount}개</span>
          {isRefreshing && <Loader2 className="ml-1.5 inline size-3.5 animate-spin text-ink-tertiary" aria-label="새로 맞추는 중" />}
        </h2>
        {!isPast && (
          <button
            type="button"
            onClick={() => onSlotPress(date, firstGap?.startMinute ?? BUSINESS_START_HOUR_KST * 60)}
            className="ds-btn-text shrink-0 text-sm"
          >
            <Plus className="size-4" aria-hidden />
            수업 예약
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-subtle py-8 text-center text-sm text-ink-tertiary">이날은 수업이 없었어요</p>
      ) : (
        <motion.ol
          key={date}
          variants={listContainerVariants}
          initial={reduceMotion ? false : "hidden"}
          animate="show"
          className="space-y-1"
        >
          {rows.map((row) => {
            if (row.kind === "now") {
              return (
                <motion.li
                  key="now"
                  variants={listItemVariants}
                  aria-label={`지금 ${minuteLabel(row.minute)}`}
                  className="flex items-center gap-3 py-1"
                >
                  <span className="w-12 shrink-0 text-xs font-bold tabular-nums">{minuteLabel(row.minute)}</span>
                  <span className="size-2 shrink-0 rounded-full bg-ink" aria-hidden />
                  <span className="h-px flex-1 bg-ink" aria-hidden />
                </motion.li>
              );
            }

            if (row.kind === "gap") {
              return (
                <motion.li key={`gap-${row.startMinute}`} variants={listItemVariants}>
                  <button
                    type="button"
                    onClick={() => onSlotPress(date, row.startMinute)}
                    className="ds-press flex min-h-12 w-full items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 text-left"
                  >
                    <span className="flex-1 text-sm tabular-nums text-ink-tertiary">
                      {minuteLabel(row.startMinute)} – {minuteLabel(row.endMinute)} 비어 있음
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink">
                      <Plus className="size-4" aria-hidden />
                      예약
                    </span>
                  </button>
                </motion.li>
              );
            }

            const { lesson } = row;
            const status = lessonStatusLine(lesson);
            const done = lesson.status !== "scheduled";
            return (
              <motion.li key={lesson.id} variants={listItemVariants}>
                <button
                  type="button"
                  disabled={lesson.pending}
                  onClick={() => onLessonPress(lesson.id)}
                  aria-label={`${formatTime(lesson.startsAt)} ${lesson.memberName}님 수업, ${status.text}`}
                  className={cn(
                    "ds-press flex min-h-16 w-full items-center gap-3 rounded-2xl px-1 py-2 text-left hover:bg-subtle/60",
                    lesson.pending && "opacity-60",
                  )}
                >
                  <span className="w-12 shrink-0">
                    <span className={cn("block text-[15px] font-bold tabular-nums", done ? "text-ink-tertiary" : "text-ink")}>
                      {formatTime(lesson.startsAt)}
                    </span>
                    <span className="block text-[11px] tabular-nums text-ink-tertiary">{formatTime(lesson.endsAt)}</span>
                  </span>
                  <MemberAvatar id={lesson.memberId} name={lesson.memberName} size="sm" muted={done} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-[16px] font-bold",
                        done && "text-ink-tertiary",
                        lesson.status === "no_show" && "line-through",
                      )}
                    >
                      {lesson.memberName}님
                    </span>
                    <span
                      className={cn(
                        "block truncate text-[13px]",
                        status.tone === "danger" ? "font-semibold text-red-600" : "text-ink-tertiary",
                      )}
                    >
                      {status.text}
                    </span>
                  </span>
                  {lesson.pending ? (
                    <Loader2 className="size-4 shrink-0 animate-spin text-ink-tertiary" aria-hidden />
                  ) : lesson.status === "completed" ? (
                    <Check className="size-5 shrink-0 text-ink-tertiary" aria-hidden />
                  ) : (
                    <ChevronRight className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
                  )}
                </button>
              </motion.li>
            );
          })}
        </motion.ol>
      )}
    </section>
  );
}
