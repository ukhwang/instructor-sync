"use client";

import { motion, useReducedMotion } from "motion/react";

import { avatarTone, shortMemberName } from "@/lib/avatar-color";
import { PAGE_TRANSITION } from "@/lib/motion";
import { formatTime } from "@/lib/schedule-display";
import type { LessonBlock } from "@/lib/schedule-schemas";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 표현 전용 달력: 주(한 줄) 또는 한 달.
 * - 휴대폰: 칸에는 날짜와 수업 개수 점만.
 * - PC 한 달: 칸 안에 "19:00 민지" 칩 3개까지, 넘치면 "외 N명".
 * 데이터·핸들러는 모두 props 로 받는다.
 * ──────────────────────────────────────────────────────────── */

export type CalendarMode = "week" | "month";

const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"] as const;
const MAX_DOTS = 3;
const MAX_CHIPS = 3;

export interface ScheduleCalendarProps {
  /** 화면에 그릴 주들 (주간 모드면 1주) */
  weeks: string[][];
  /** 한 달 모드에서 이번 달이 아닌 날을 흐리게 하기 위한 'YYYY-MM' */
  monthKey: string;
  mode: CalendarMode;
  selectedDate: string;
  today: string;
  lessonsByDate: Record<string, LessonBlock[]>;
  /** PC 한 달 보기: 칸 안에 시간·회원 칩을 그린다 */
  showChips: boolean;
  onSelectDate: (date: string) => void;
}

export function ScheduleCalendar({
  weeks,
  monthKey,
  mode,
  selectedDate,
  today,
  lessonsByDate,
  showChips,
  onSelectDate,
}: ScheduleCalendarProps) {
  const reduceMotion = useReducedMotion();

  return (
    <div role="grid" aria-label={mode === "month" ? "한 달 달력" : "주간 달력"}>
      <div role="row" className="grid grid-cols-7 text-center">
        {WEEKDAY_LABELS.map((label, index) => (
          <span
            key={label}
            role="columnheader"
            className={cn("pb-2 text-xs font-medium", index >= 5 ? "text-ink-tertiary/70" : "text-ink-tertiary")}
          >
            {label}
          </span>
        ))}
      </div>

      <motion.div
        key={`${mode}-${weeks[0]?.[0] ?? ""}`}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={PAGE_TRANSITION}
        className={cn(showChips && "overflow-hidden rounded-[20px] border border-line")}
      >
        {weeks.map((week) => (
          <div
            key={week[0]}
            role="row"
            className={cn("grid grid-cols-7", showChips && "border-b border-line last:border-b-0")}
          >
            {week.map((date) => {
              const lessons = lessonsByDate[date] ?? [];
              const inMonth = mode === "week" || date.startsWith(monthKey);
              const selected = date === selectedDate;
              const isToday = date === today;
              const dayNumber = Number(date.slice(8, 10));
              const label = `${Number(date.slice(5, 7))}월 ${dayNumber}일, 수업 ${lessons.length}개`;

              if (showChips) {
                return (
                  <button
                    key={date}
                    type="button"
                    role="gridcell"
                    aria-selected={selected}
                    aria-label={label}
                    onClick={() => onSelectDate(date)}
                    className={cn(
                      "flex min-h-[112px] flex-col gap-1 border-r border-line p-2 text-left transition-colors last:border-r-0 hover:bg-subtle/60",
                      selected && "bg-subtle",
                      !inMonth && "text-ink-tertiary/50",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-7 items-center justify-center rounded-full text-sm tabular-nums",
                        isToday ? "bg-ink font-bold text-white" : selected ? "font-bold text-ink" : "font-medium",
                      )}
                    >
                      {dayNumber}
                    </span>
                    {lessons.slice(0, MAX_CHIPS).map((lesson) => (
                      <span
                        key={lesson.id}
                        title={`${formatTime(lesson.startsAt)} ${lesson.memberName}님`}
                        className={cn(
                          "truncate rounded-md px-1.5 py-0.5 text-xs font-semibold text-ink",
                          lesson.status !== "scheduled" && "opacity-50",
                          lesson.badge === "pain" && "ring-1 ring-inset ring-red-500",
                        )}
                        style={{ backgroundColor: avatarTone(lesson.memberId).bg }}
                      >
                        <span className="tabular-nums">{formatTime(lesson.startsAt)}</span> {shortMemberName(lesson.memberName)}
                      </span>
                    ))}
                    {lessons.length > MAX_CHIPS && (
                      <span className="px-1.5 text-xs font-semibold text-ink-tertiary">외 {lessons.length - MAX_CHIPS}명</span>
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={date}
                  type="button"
                  role="gridcell"
                  aria-selected={selected}
                  aria-label={label}
                  onClick={() => onSelectDate(date)}
                  className="ds-press flex min-h-14 flex-col items-center gap-1 py-1"
                >
                  <span
                    className={cn(
                      "inline-flex size-9 items-center justify-center rounded-full text-[15px] tabular-nums",
                      selected
                        ? "bg-ink font-bold text-white"
                        : isToday
                          ? "font-bold text-ink ring-1 ring-inset ring-ink"
                          : inMonth
                            ? "font-medium text-ink"
                            : "font-medium text-ink-tertiary/50",
                    )}
                  >
                    {dayNumber}
                  </span>
                  <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                    {lessons.slice(0, MAX_DOTS).map((lesson) => (
                      <span
                        key={lesson.id}
                        title={`${formatTime(lesson.startsAt)} ${lesson.memberName}님`}
                        className={cn(
                          "size-1.5 rounded-full",
                          lesson.badge === "pain" ? "bg-red-600" : inMonth ? "bg-ink" : "bg-line-strong",
                        )}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
