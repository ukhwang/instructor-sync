/**
 * 달력 + 하루 목록(아젠다) 화면용 순수 계산.
 * 서버 데이터는 바꾸지 않고, 이미 받은 주간 보드의 수업 목록을 화면 모양으로만 다시 묶는다.
 */
import {
  BUSINESS_END_HOUR_KST,
  BUSINESS_START_HOUR_KST,
  SLOT_MINUTES,
  addDays,
  kstDateOf,
  kstMinutesOfDay,
  mondayOf,
  type LessonBlock,
} from "./schedule-schemas";

export type AgendaRow =
  | { kind: "lesson"; lesson: LessonBlock }
  | { kind: "gap"; startMinute: number; endMinute: number }
  | { kind: "now"; minute: number };

const DAY_START_MIN = BUSINESS_START_HOUR_KST * 60;
const DAY_END_MIN = BUSINESS_END_HOUR_KST * 60;

/** 취소된 수업은 달력·목록에서 뺀다 (주간 보드와 같은 기준) */
export function isVisibleLesson(lesson: LessonBlock): boolean {
  return lesson.status !== "cancelled";
}

function lessonEndMinute(lesson: LessonBlock): number {
  const start = kstMinutesOfDay(lesson.startsAt);
  const durationMin = Math.max(0, Math.round((Date.parse(lesson.endsAt) - Date.parse(lesson.startsAt)) / 60_000));
  return Math.min(24 * 60, start + durationMin);
}

function ceilToSlot(minute: number): number {
  return Math.ceil(minute / SLOT_MINUTES) * SLOT_MINUTES;
}

/** 날짜별로 수업을 모으고 시작 시각 순으로 정렬한다 */
export function groupLessonsByDate(lessons: LessonBlock[]): Record<string, LessonBlock[]> {
  const grouped: Record<string, LessonBlock[]> = {};
  for (const lesson of lessons) {
    if (!isVisibleLesson(lesson)) continue;
    const date = kstDateOf(lesson.startsAt);
    (grouped[date] ??= []).push(lesson);
  }
  for (const date of Object.keys(grouped)) {
    grouped[date].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }
  return grouped;
}

/**
 * 하루 목록 행을 만든다.
 * - 수업은 시간 순서대로.
 * - 운영 시간 안의 30분 이상 빈 시간은 한 줄("비어 있음")로 접는다. 지난 날짜·지난 시각에는 만들지 않는다.
 * - 오늘이면 '지금' 선을 알맞은 자리에 넣는다.
 */
export function buildAgendaRows(date: string, lessons: LessonBlock[], now: Date): AgendaRow[] {
  const today = kstDateOf(now);
  const nowMinute = kstMinutesOfDay(now.toISOString());
  const sorted = lessons
    .filter((lesson) => isVisibleLesson(lesson) && kstDateOf(lesson.startsAt) === date)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  const isPast = date < today;
  const isToday = date === today;
  const bookableFrom = isPast ? DAY_END_MIN : isToday ? Math.max(DAY_START_MIN, ceilToSlot(nowMinute)) : DAY_START_MIN;

  const rows: AgendaRow[] = [];
  let cursor = DAY_START_MIN;
  const pushGap = (from: number, to: number) => {
    const start = Math.max(from, bookableFrom);
    const end = Math.min(to, DAY_END_MIN);
    if (end - start >= SLOT_MINUTES) rows.push({ kind: "gap", startMinute: start, endMinute: end });
  };

  for (const lesson of sorted) {
    const start = kstMinutesOfDay(lesson.startsAt);
    pushGap(cursor, start);
    rows.push({ kind: "lesson", lesson });
    cursor = Math.max(cursor, lessonEndMinute(lesson));
  }
  pushGap(cursor, DAY_END_MIN);

  if (isToday) {
    const index = rows.findIndex((row) =>
      row.kind === "lesson" ? kstMinutesOfDay(row.lesson.startsAt) > nowMinute : row.kind === "gap" && row.startMinute >= nowMinute,
    );
    const marker: AgendaRow = { kind: "now", minute: nowMinute };
    if (index === -1) rows.push(marker);
    else rows.splice(index, 0, marker);
  }
  return rows;
}

/** 한 달 달력 칸: 월요일 시작, 그 달을 덮는 주(4~6주)의 날짜 */
export function monthGridWeeks(anchorDate: string): string[][] {
  const firstOfMonth = `${anchorDate.slice(0, 7)}-01`;
  const lastOfMonth = addDays(`${nextMonthKey(anchorDate)}-01`, -1);
  const weeks: string[][] = [];
  for (let weekStart = mondayOf(`${firstOfMonth}T00:00:00+09:00`); weekStart <= lastOfMonth; weekStart = addDays(weekStart, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)));
  }
  return weeks;
}

/** 'YYYY-MM-DD' → 다음 달 'YYYY-MM' */
export function nextMonthKey(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** 'YYYY-MM-DD' → 같은 날(없으면 말일)의 한 달 뒤/앞 */
export function shiftMonth(date: string, delta: number): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7)) - 1 + delta;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(Number(date.slice(8, 10)), lastDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function minuteLabel(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"] as const;

/** '12월 1일 화요일' */
export function agendaDateLabel(date: string): string {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 ${WEEKDAY_NAMES[weekday]}요일`;
}
