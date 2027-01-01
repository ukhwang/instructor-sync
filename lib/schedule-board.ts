import { parseFeedbackNote } from "./feedback-note";
import {
  PAIN_ALERT_THRESHOLD,
  lessonStatusSchema,
  type HomeworkBadge,
  type LessonBlock,
  type WeekBoard,
} from "./schedule-schemas";

/* ────────────────────────────────────────────────────────────
 * 주간 보드 조립 (순수 함수, I/O 없음 → 단위 테스트 대상)
 *
 * 수업 L 의 뱃지 = L 시작 전 마지막으로 출제된(회수되지 않은) 숙제의 제출 결과.
 * 즉 "지난 수업에서 낸 숙제를 이번 수업 전에 어떻게 했나"를 보여준다.
 * ──────────────────────────────────────────────────────────── */

export interface LessonRow {
  id: string;
  member_id: string;
  starts_at: string;
  ends_at: string;
  status: string;
}

export interface MemberRow {
  id: string;
  name: string;
  package_remaining: number | null;
  package_total: number | null;
}

export interface HomeworkRow {
  id: string;
  member_id: string;
  created_at: string;
  status: string;
  revoked_at: string | null;
}

export interface SubmissionRow {
  homework_id: string;
  submitted_at: string;
  snapshot: unknown;
}

export interface SubmissionSummary {
  result: "complete" | "partial" | "cant" | null;
  painScore: number | null;
  painAreas: string[];
  /** 운동 중 '아파요'로 바로 보낸 기록이 반영됐는지 (최종 제출 전에도 원장 화면에 보이게) */
  live?: true;
  discomfortTone?: "danger" | "warning" | null;
  discomfortSummary?: string | null;
}

/** 회원이 운동 중 바로 보낸 통증 기록 (homework_logs, payload.source = 'live') */
export interface LivePainRow {
  homework_id: string;
  created_at: string;
  pain_level: number;
  pain_areas: string[];
  discomfortTone?: "danger" | "warning" | null;
  discomfortSummary?: string | null;
}

/** 제출 요약에 실시간 통증 기록을 겹친다. 더 높은 통증 점수와 부위 합집합을 쓴다. */
export function mergeLivePain(submission: SubmissionSummary | null, live: LivePainRow | null): SubmissionSummary | null {
  if (!live) return submission;
  const level = Math.max(0, Math.min(10, Math.round(live.pain_level)));
  const toneRank = (tone: "danger" | "warning" | null | undefined) => (tone === "danger" ? 2 : tone === "warning" ? 1 : 0);
  if (!submission) {
    return {
      result: null,
      painScore: level,
      painAreas: [...live.pain_areas],
      live: true,
      discomfortTone: live.discomfortTone ?? null,
      discomfortSummary: live.discomfortSummary ?? null,
    };
  }
  const painScore = Math.max(submission.painScore ?? 0, level);
  const painAreas = [...new Set([...submission.painAreas, ...live.pain_areas])];
  const pickLiveTone = toneRank(live.discomfortTone) >= toneRank(submission.discomfortTone);
  return {
    ...submission,
    painScore,
    painAreas,
    live: true,
    discomfortTone: pickLiveTone ? (live.discomfortTone ?? submission.discomfortTone ?? null) : (submission.discomfortTone ?? null),
    discomfortSummary: pickLiveTone
      ? (live.discomfortSummary ?? submission.discomfortSummary ?? null)
      : (submission.discomfortSummary ?? null),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 불변 제출 스냅샷(v2) → 요약. 알 수 없는 형태는 null 필드로 안전하게 접는다. */
export function summarizeSubmission(snapshot: unknown): SubmissionSummary {
  const record = asRecord(snapshot);
  if (!record) return { result: null, painScore: null, painAreas: [] };

  const rawResult = record.result;
  const result = rawResult === "complete" || rawResult === "partial" || rawResult === "cant" ? rawResult : null;
  const note = typeof record.note === "string" ? record.note : null;
  const parsedNote = parseFeedbackNote(note);

  let painScore = parsedNote.painScore;
  if (painScore === null && typeof record.discomfort_level === "number" && record.discomfort_level > 1) {
    painScore = Math.min(10, Math.round(record.discomfort_level));
  }
  return { result, painScore, painAreas: parsedNote.painAreas };
}

export function deriveHomeworkBadge(input: {
  hasHomework: boolean;
  submission: SubmissionSummary | null;
}): HomeworkBadge {
  if (!input.hasHomework) return "none";
  const submission = input.submission;
  if (
    submission?.discomfortTone === "danger" ||
    submission?.discomfortTone === "warning" ||
    (submission?.painScore !== null && submission?.painScore !== undefined && submission.painScore >= PAIN_ALERT_THRESHOLD)
  ) {
    return "pain";
  }
  if (submission?.result === "complete") return "done";
  return "in_progress";
}

export function describeHomework(input: {
  hasHomework: boolean;
  submission: SubmissionSummary | null;
}): string {
  if (!input.hasHomework) return "숙제 없음";
  const submission = input.submission;
  if (!submission) return "숙제 진행 중 (미제출)";
  const parts: string[] = [];
  if (submission.result === "complete") parts.push("숙제 완료");
  else if (submission.result === "partial") parts.push("일부 수행");
  else if (submission.result === "cant") parts.push("수행 못 함");
  else if (submission.live) parts.push(submission.discomfortSummary ? "운동 중 불편함 기록" : "운동 중 통증 보고");
  else parts.push("제출됨");
  if (submission.discomfortSummary) {
    parts.push(submission.discomfortSummary);
  } else if (submission.painScore !== null && submission.painScore > 0) {
    const areas = submission.painAreas.length > 0 ? ` · ${submission.painAreas.join(", ")}` : "";
    parts.push(`통증 ${submission.painScore}/10${areas}`);
  }
  return parts.join(" · ");
}

export function assembleWeekBoard(input: {
  weekStart: string;
  now: Date;
  lessons: LessonRow[];
  members: MemberRow[];
  homeworks: HomeworkRow[];
  submissions: SubmissionRow[];
  /** 선택: 운동 중 바로 보낸 통증 기록 */
  livePain?: LivePainRow[];
}): WeekBoard {
  const membersById = new Map(input.members.map((member) => [member.id, member]));

  const homeworksByMember = new Map<string, HomeworkRow[]>();
  for (const homework of input.homeworks) {
    if (homework.revoked_at || homework.status === "revoked") continue;
    const list = homeworksByMember.get(homework.member_id) ?? [];
    list.push(homework);
    homeworksByMember.set(homework.member_id, list);
  }
  for (const list of homeworksByMember.values()) {
    list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }

  const submissionByHomework = new Map<string, SubmissionSummary>();
  for (const submission of input.submissions) {
    submissionByHomework.set(submission.homework_id, summarizeSubmission(submission.snapshot));
  }
  const latestLivePain = new Map<string, LivePainRow>();
  for (const row of input.livePain ?? []) {
    const current = latestLivePain.get(row.homework_id);
    if (!current || Date.parse(row.created_at) > Date.parse(current.created_at)) latestLivePain.set(row.homework_id, row);
  }

  const lessons: LessonBlock[] = [];
  for (const row of input.lessons) {
    const member = membersById.get(row.member_id);
    const status = lessonStatusSchema.safeParse(row.status);
    if (!member || !status.success) continue;

    const startsAtMs = Date.parse(row.starts_at);
    const homework = (homeworksByMember.get(row.member_id) ?? []).find(
      (candidate) => Date.parse(candidate.created_at) < startsAtMs,
    );
    const submission = homework
      ? mergeLivePain(submissionByHomework.get(homework.id) ?? null, latestLivePain.get(homework.id) ?? null)
      : null;
    const badgeInput = { hasHomework: Boolean(homework), submission };

    lessons.push({
      id: row.id,
      memberId: row.member_id,
      memberName: member.name,
      startsAt: new Date(row.starts_at).toISOString(),
      endsAt: new Date(row.ends_at).toISOString(),
      status: status.data,
      badge: deriveHomeworkBadge(badgeInput),
      homeworkSummary: describeHomework(badgeInput),
      latestPainScore: submission?.painScore ?? null,
      discomfortTone: submission?.discomfortTone ?? null,
      discomfortSummary: submission?.discomfortSummary ?? null,
      packageRemaining: Math.max(0, member.package_remaining ?? 0),
      packageTotal: Math.max(0, member.package_total ?? 0),
      pending: false,
    });
  }

  lessons.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return { weekStart: input.weekStart, generatedAt: input.now.toISOString(), lessons };
}
