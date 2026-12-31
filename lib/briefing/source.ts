import 'server-only';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  FeedbackInputSchema,
  PainAreaSchema,
  type FeedbackInput,
} from './types';
import { parseFeedbackNote } from '@/lib/feedback-note';
import {
  parseDiscomfortReport,
  pickTopDiscomfortEntry,
  type DiscomfortReport,
} from '@/lib/discomfort/body-maps';
import { summarizeSubmission } from '@/lib/schedule-board';
import { asDataAccessError } from '@/lib/data-access-error';

/**
 * ⚠️ 이 파일이 기존 DB 와 맞닿는 유일한 지점이다.
 * 회원 피드백은 homework_submissions.snapshot(불변) + note 규약(lib/feedback-note.ts)과
 * workouts.discomfort_entries / homework_logs.payload.discomfort_report 에서 읽는다.
 * 조회는 로그인한 강사의 세션(RLS)으로 실행되므로 다른 센터 회원은 조회되지 않는다.
 */
const MEMBERS_TABLE = 'members';
const SUBMISSIONS_TABLE = 'homework_submissions';

const MemberRowSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
});

/** 불변 제출 스냅샷(v2)에서 브리핑에 필요한 필드만 읽는다. */
const SnapshotSchema = z.object({
  result: z.enum(['complete', 'partial', 'cant']).nullable().optional(),
  discomfort_level: z.number().nullable().optional(),
  note: z.string().nullable().optional(),
  exercises: z
    .array(
      z.object({
        target_sets: z.number().int().min(0).nullable().optional(),
        completed: z.boolean().nullable().optional(),
      }),
    )
    .nullable()
    .optional(),
});

const SubmissionRowSchema = z.object({
  submitted_at: z.string(),
  snapshot: z.unknown(),
});

const MOOD_TO_FEEL = { good: 'good', hard: 'okay', pain: 'hurt' } as const;

export interface RecentFeedbackResult {
  memberName: string;
  /** null = 회원은 있으나 제출된 피드백이 없음 (미응답) */
  feedback: FeedbackInput | null;
}

function toFeedbackInput(
  submittedAt: string,
  rawSnapshot: unknown,
  discomfortReport: DiscomfortReport | null,
): FeedbackInput | null {
  const snapshot = SnapshotSchema.safeParse(rawSnapshot);
  if (!snapshot.success) return null;

  const note = parseFeedbackNote(snapshot.data.note ?? null);
  const summary = summarizeSubmission(rawSnapshot);

  let completedSets = note.completedSets;
  let prescribedSets = note.totalSets;
  if (completedSets === null || prescribedSets === null) {
    const exercises = snapshot.data.exercises ?? [];
    const total = exercises.reduce((sum, item) => sum + Math.max(1, item.target_sets ?? 1), 0);
    const done = exercises.reduce(
      (sum, item) => sum + (item.completed ? Math.max(1, item.target_sets ?? 1) : 0),
      0,
    );
    completedSets = done;
    prescribedSets = Math.max(1, total);
  }

  const painAreas = summary.painAreas.flatMap((area) => {
    const parsed = PainAreaSchema.safeParse(area);
    return parsed.success ? [parsed.data] : [];
  });

  const parsed = FeedbackInputSchema.safeParse({
    submittedAt,
    completedSets,
    prescribedSets,
    feel: note.mood ? MOOD_TO_FEEL[note.mood] : null,
    painAreas,
    painScore: summary.painScore,
    voiceMemo: note.memo,
    discomfortReport,
  });
  return parsed.success ? parsed.data : null;
}

interface ReportCandidate {
  at: string;
  report: DiscomfortReport;
  note: string | null;
}

/**
 * 회원의 가장 최근 피드백 1건을 조회한다.
 * - 회원을 찾지 못하면(다른 센터 회원 포함, RLS) null
 * - 조회 오류는 DataAccessError 로 던진다. 호출 측이 샘플로 위장하지 않고 실패를 보여준다.
 * - 회원·제출·불편 리포트 조회는 서로 독립이므로 병렬로 실행한다.
 */
export async function fetchRecentFeedback(
  memberId: string,
): Promise<RecentFeedbackResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw asDataAccessError('briefing.config');
  }

  const supabase = await createClient();

  const [memberRes, submissionRes, workoutRes, logRes] = await Promise.all([
    supabase.from(MEMBERS_TABLE).select('id, name').eq('id', memberId).maybeSingle(),
    supabase
      .from(SUBMISSIONS_TABLE)
      .select('submitted_at, snapshot, homework!inner(member_id)')
      .eq('homework.member_id', memberId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('workouts')
      .select('created_at, discomfort_entries, homework!inner(member_id)')
      .eq('homework.member_id', memberId)
      .not('discomfort_entries', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('homework_logs')
      .select('created_at, payload, homework!inner(member_id)')
      .eq('homework.member_id', memberId)
      .eq('kind', 'pain')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (memberRes.error) throw asDataAccessError('briefing.member', memberRes.error);
  if (!memberRes.data) return null;

  const member = MemberRowSchema.safeParse(memberRes.data);
  if (!member.success) return null;

  if (submissionRes.error) {
    console.error('[briefing] 제출 조회 실패', submissionRes.error.code ?? '', submissionRes.error.message);
    throw asDataAccessError('briefing.submission', submissionRes.error);
  }

  const candidates: ReportCandidate[] = [];
  if (!workoutRes.error && workoutRes.data) {
    const raw = workoutRes.data as { created_at?: string; discomfort_entries?: unknown };
    const parsed = parseDiscomfortReport(raw.discomfort_entries);
    if (parsed && raw.created_at) {
      candidates.push({ at: raw.created_at, report: parsed, note: null });
    }
  }
  if (!logRes.error && logRes.data) {
    const raw = logRes.data as { created_at?: string; payload?: unknown };
    const parsed = parseDiscomfortReport(raw.payload);
    if (parsed && raw.created_at) {
      const payload = raw.payload && typeof raw.payload === 'object' ? (raw.payload as Record<string, unknown>) : null;
      const logNote = typeof payload?.note === 'string' && payload.note.trim() ? payload.note.trim() : null;
      candidates.push({ at: raw.created_at, report: parsed, note: logNote });
    }
  }
  candidates.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const latestReport = candidates[0] ?? null;

  if (!submissionRes.data) {
    if (!latestReport) {
      return { memberName: member.data.name, feedback: null };
    }
    const top = pickTopDiscomfortEntry(latestReport.report.entries);
    const parsedFeedback = FeedbackInputSchema.safeParse({
      submittedAt: latestReport.at,
      completedSets: 0,
      prescribedSets: 1,
      feel: top?.symptom === 'tingle' ? 'hurt' : top?.symptom === 'sharp' ? 'okay' : null,
      painAreas: [],
      painScore: top?.pain_score ?? null,
      voiceMemo: latestReport.note,
      discomfortReport: latestReport.report,
    });
    return {
      memberName: member.data.name,
      feedback: parsedFeedback.success ? parsedFeedback.data : null,
    };
  }

  const row = SubmissionRowSchema.safeParse(submissionRes.data);
  if (!row.success) return { memberName: member.data.name, feedback: null };

  return {
    memberName: member.data.name,
    feedback: toFeedbackInput(row.data.submitted_at, row.data.snapshot, latestReport?.report ?? null),
  };
}
