"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Dumbbell, Flame, Loader2, Mic, Repeat, RotateCcw, Square, Volume2, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { vibrate } from "@/lib/kakao-share";
import { FEEDBACK_MOODS, PAIN_AREAS, type FeedbackMood, type Homework, type HomeworkItem, type Member, type PainArea, type VoiceCoachSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CARD_SPRING, EASE_OUT, PAGE_TRANSITION, POP_SPRING, PRESS_SCALE, PUSH_TRANSITION } from "@/lib/motion";
import { createRequestId } from "@/lib/homework-assignment";
import { submitSurveyInputSchema, type SubmitSurveyInput } from "@/lib/loop-schemas";
import { PAIN_AREA_BODY_PART, type MemberLoop } from "@/lib/loop-types";
import { submitDemoWorkout } from "@/lib/demo-loop";
import { PrecheckCard } from "@/components/member/PrecheckCard";
import { estimateItemSetSeconds, formatHomeworkItemAmount } from "@/lib/homework-amount";
import { primeMediaChannels } from "@/lib/voice-coach/media-audio";
import { VoiceCoachSession, resumeAudioFromGesture, unlockAudioFromGesture, type VoiceCoachProgress } from "@/app/h/[token]/VoiceCoachSession";
import { BuddySays, PencilBuddy } from "@/components/member/PencilBuddy";
import { IssueSheet, LaterSheet } from "@/components/member/WorkoutSheets";
import { FloatingCheki } from "@/components/cheki/FloatingCheki";
import { useChekiStore } from "@/stores/cheki-store";
import { useSavedProgress } from "@/components/member/useSavedProgress";
import { streakAfterToday, weekCountAfterToday, type MemberLinkProgress } from "@/lib/member-link-schemas";

/* ────────────────────────────────────────────────────────────
 * 1. Zod Schemas (lib/homework-schemas 에서 일원화)
 * ──────────────────────────────────────────────────────────── */

import {
  logSetInputSchema,
  submitFeedbackInputSchema,
  type LogSetInput,
  type SubmitFeedbackInput,
} from "@/lib/homework-schemas";

export { logSetInputSchema, submitFeedbackInputSchema, type LogSetInput, type SubmitFeedbackInput };

/* ────────────────────────────────────────────────────────────
 * 2. Props
 * ──────────────────────────────────────────────────────────── */

export interface MemberHomeworkClientProps {
  homework: Homework;
  member: Pick<Member, "id" | "name">;
  /** Server Action: 세트 완료 이벤트 기록 */
  onLogSet: (input: LogSetInput) => Promise<void>;
  /** Server Action: 최종 피드백 제출 (실패는 값으로 돌려받는다) */
  onSubmitFeedback: (input: SubmitFeedbackInput) => Promise<SubmitFeedbackOutcome>;
  /** Server Action: 동작별 기록 + 통증 설문 (3단계). 없으면 기존 경로만 쓴다. */
  onSubmitSurvey?: (input: SubmitSurveyInput) => Promise<SubmitSurveyOutcome>;
  /** 회원 본인 제출 일수 집계 (연속 일수 뱃지). 없으면 뱃지 숫자를 숨긴다. */
  progress?: MemberLinkProgress | null;
  /** 3단계: 다음 수업 사전 체크·원장 한마디·동작 매핑 (RPC 없으면 null) */
  loop?: MemberLoop | null;
  /** 공개 데모 토큰: 서버 대신 브라우저에만 저장한다 */
  demo?: boolean;
  /** 소리 확인(1-5)에서 이미 연 오디오 — 음성 코치가 이어서 쓴다 */
  initialAudioCtx?: AudioContext | null;
  /** false 면 건강정보 동의 전: 운동은 할 수 있지만 사전 통증·느낌·메모를 원장님께 보내지 않는다 */
  recordingEnabled?: boolean;
  /** 동의 화면을 다시 연다 (기록 없이 끝나려는 회원이 마음을 바꿨을 때, 또는 서버가 동의를 요구할 때) */
  onRequestConsent?: () => void;
}

export type SubmitFeedbackOutcome =
  | { ok: true; alreadySubmitted: boolean }
  | { ok: false; message: string; retryable: boolean; consentRequired?: boolean };

export type SubmitSurveyOutcome =
  | { ok: true; alerts: string[]; savedToWorkouts: boolean }
  | { ok: false; message: string; retryable: boolean; consentRequired?: boolean };

/* ────────────────────────────────────────────────────────────
 * 3. Hooks
 * ──────────────────────────────────────────────────────────── */

const DEFAULT_REST_SEC = 30;

type Stage = "summary" | "workout" | "feedback" | "done";
type Phase = { kind: "exercise" } | { kind: "rest"; endsAt: number; durationSec: number };

interface SessionState {
  stage: Stage;
  index: number;
  /** 현재 수행할 세트(0-based) */
  setIndex: number;
  phase: Phase;
}

function sumSets(items: HomeworkItem[]): number {
  return items.reduce((acc, item) => acc + Math.max(1, item.sets ?? 1), 0);
}

/** 오프라인·일시 오류에 대비한 세트 로그 큐. 낙관적 진행 + 순차 재시도 */
function useSetLogQueue(onLogSet: (input: LogSetInput) => Promise<void>) {
  const pendingRef = useRef<LogSetInput[]>([]);
  const flushingRef = useRef<boolean>(false);
  const [hasSyncError, setHasSyncError] = useState<boolean>(false);

  const flush = useCallback(async (): Promise<boolean> => {
    if (flushingRef.current) return pendingRef.current.length === 0;
    flushingRef.current = true;
    try {
      while (pendingRef.current.length > 0) {
        const next = pendingRef.current[0];
        if (!next) break;
        await onLogSet(next);
        pendingRef.current.shift();
      }
      setHasSyncError(false);
      return true;
    } catch {
      setHasSyncError(true);
      return false;
    } finally {
      flushingRef.current = false;
    }
  }, [onLogSet]);

  const enqueue = useCallback(
    (input: LogSetInput) => {
      const parsed = logSetInputSchema.safeParse(input);
      if (!parsed.success) return;
      pendingRef.current.push(parsed.data);
      void flush();
    },
    [flush],
  );

  useEffect(() => {
    const handleOnline = () => {
      void flush();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [flush]);

  return { enqueue, flush, hasSyncError };
}

export function useHomeworkSession(homework: Homework, onLogSet: (input: LogSetInput) => Promise<void>) {
  const items = useMemo<HomeworkItem[]>(
    () => [...(homework.items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [homework.items],
  );
  const totalSets = useMemo<number>(() => sumSets(items), [items]);

  const [state, setState] = useState<SessionState>({
    stage: items.length === 0 ? "feedback" : "summary",
    index: 0,
    setIndex: 0,
    phase: { kind: "exercise" },
  });
  const [now, setNow] = useState<number>(0);
  const { enqueue, flush, hasSyncError } = useSetLogQueue(onLogSet);
  // 음성 코치로 마친 진행 상황을 최종 피드백 판정에 그대로 쓴다.
  const [voiceSummary, setVoiceSummary] = useState<VoiceCoachSummary | null>(null);

  const currentItem: HomeworkItem | null = items[state.index] ?? null;

  const completedSets = useMemo<number>(() => {
    if (voiceSummary) return Math.min(totalSets, Math.max(0, voiceSummary.sets));
    if (state.stage !== "workout") return totalSets;
    const before = sumSets(items.slice(0, state.index));
    return before + state.setIndex;
  }, [items, state.index, state.setIndex, state.stage, totalSets, voiceSummary]);

  const completeSet = useCallback(() => {
    if (state.stage !== "workout" || state.phase.kind !== "exercise" || !currentItem) return;

    const setsForItem = Math.max(1, currentItem.sets ?? 1);
    const setNumber = state.setIndex + 1;
    vibrate(25);

    enqueue({
      token: homework.token,
      homeworkId: homework.id,
      itemId: currentItem.id,
      setNumber,
      totalSets: setsForItem,
      completedAt: new Date().toISOString(),
    });

    if (setNumber < setsForItem) {
      const restSec = currentItem.restSec ?? 0;
      const durationSec = restSec > 0 ? restSec : DEFAULT_REST_SEC;
      const startedAt = Date.now();
      setNow(startedAt);
      setState((prev) => ({
        ...prev,
        setIndex: prev.setIndex + 1,
        phase: { kind: "rest", endsAt: startedAt + durationSec * 1000, durationSec },
      }));
      return;
    }

    if (state.index < items.length - 1) {
      setState((prev) => ({ ...prev, index: prev.index + 1, setIndex: 0, phase: { kind: "exercise" } }));
      return;
    }

    setState((prev) => ({ ...prev, stage: "feedback", phase: { kind: "exercise" } }));
  }, [currentItem, enqueue, homework.id, homework.token, items.length, state.index, state.phase.kind, state.setIndex, state.stage]);

  const skipRest = useCallback(() => {
    vibrate(10);
    setState((prev) => (prev.phase.kind === "rest" ? { ...prev, phase: { kind: "exercise" } } : prev));
  }, []);

  const finish = useCallback(() => {
    setState((prev) => ({ ...prev, stage: "done" }));
  }, []);

  /** 오늘 운동 요약(2) → 직접 넘기기 운동 */
  const begin = useCallback(() => {
    setState((prev) => (prev.stage === "summary" ? { ...prev, stage: "workout", phase: { kind: "exercise" } } : prev));
  }, []);

  /** 음성 코치 종료 → 마친 진행만큼으로 기록 화면에 넘긴다. */
  const finishFromVoice = useCallback((summary: VoiceCoachSummary) => {
    setVoiceSummary(summary);
    vibrate([30, 40, 30]);
    setState((prev) => ({ ...prev, stage: "feedback", phase: { kind: "exercise" } }));
  }, []);

  useEffect(() => {
    if (state.phase.kind !== "rest") return;
    const endsAt = state.phase.endsAt;
    const intervalId = window.setInterval(() => {
      const current = Date.now();
      if (current >= endsAt) {
        window.clearInterval(intervalId);
        vibrate([80, 60, 80]);
        setState((prev) => (prev.phase.kind === "rest" ? { ...prev, phase: { kind: "exercise" } } : prev));
        return;
      }
      setNow(current);
    }, 200);
    return () => window.clearInterval(intervalId);
  }, [state.phase]);

  const restRemainingSec =
    state.phase.kind === "rest" ? Math.max(0, Math.ceil((state.phase.endsAt - now) / 1000)) : 0;
  const restProgress =
    state.phase.kind === "rest" ? Math.min(1, Math.max(0, 1 - (state.phase.endsAt - now) / (state.phase.durationSec * 1000))) : 0;

  /** 모든 세트를 끝낸 동작 id. 서버가 이 목록으로 완료/일부/못함을 판정한다. */
  const completedItemIds = useMemo<string[]>(() => {
    if (voiceSummary) return voiceSummary.itemIds;
    const done = state.stage === "workout" ? items.slice(0, state.index) : items;
    return done.map((item) => item.id);
  }, [items, state.index, state.stage, voiceSummary]);

  return {
    items,
    totalSets,
    completedSets,
    completedItemIds,
    state,
    currentItem,
    completeSet,
    skipRest,
    finish,
    begin,
    finishFromVoice,
    logSet: enqueue,
    restRemainingSec,
    restProgress,
    flushLogs: flush,
    hasSyncError,
  };
}

import { useVoiceMemo } from "@/components/member/useVoiceMemo";
export { useVoiceMemo };

export function useFeedbackForm() {
  const [mood, setMood] = useState<FeedbackMood | null>(null);
  const [painAreas, setPainAreas] = useState<PainArea[]>([]);
  const [painScore, setPainScore] = useState<number | null>(null);
  const [numbness, setNumbness] = useState<boolean>(false);

  // 체키 '반창고' 장면: 통증 부위를 0개 → 1개 이상으로 처음 고를 때 한 번만 보낸다.
  const painAreaCount = useRef<number>(0);
  useEffect(() => {
    if (painAreaCount.current === 0 && painAreas.length > 0) {
      useChekiStore.getState().emit({ type: "painSelected" });
    }
    painAreaCount.current = painAreas.length;
  }, [painAreas.length]);

  const selectMood = useCallback((next: FeedbackMood) => {
    vibrate(15);
    setMood(next);
    if (next === "good") {
      setPainAreas([]);
      setPainScore(null);
      setNumbness(false);
    }
  }, []);

  const togglePainArea = useCallback((area: PainArea) => {
    vibrate(10);
    setPainAreas((prev) => {
      const next = prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area];
      if (next.length === 0) setPainScore(null);
      return next;
    });
  }, []);

  const selectPainScore = useCallback((score: number) => {
    vibrate(10);
    setPainScore(score);
  }, []);

  return { mood, painAreas, painScore, numbness, selectMood, togglePainArea, selectPainScore, setNumbness };
}

/* ────────────────────────────────────────────────────────────
 * 4. UI
 * ──────────────────────────────────────────────────────────── */

const MOOD_OPTIONS: ReadonlyArray<{ value: FeedbackMood; emoji: string; label: string }> = [
  { value: "good", emoji: "😃", label: "괜찮았어요" },
  { value: "hard", emoji: "😐", label: "약간 불편" },
  { value: "pain", emoji: "😣", label: "많이 아픔" },
];

const MOOD_TO_FEEL = { good: "good", hard: "uneasy", pain: "hurt" } as const;

const PAIN_SCORES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function MemberHomeworkClient({
  homework,
  member,
  onLogSet,
  onSubmitFeedback,
  onSubmitSurvey,
  recordingEnabled = true,
  onRequestConsent,
  progress = null,
  loop = null,
  demo = false,
  initialAudioCtx = null,
}: MemberHomeworkClientProps) {
  const session = useHomeworkSession(homework, onLogSet);
  const savedProgress = useSavedProgress(homework.id);
  // 운동 중 '아파요·질문'을 바로 저장하지 못했을 때 마지막 제출 메모에 붙일 문장
  const [deferredNotes, setDeferredNotes] = useState<string[]>([]);
  const [sheet, setSheet] = useState<
    | { kind: "issue"; progress: VoiceCoachProgress }
    | { kind: "later"; progress: VoiceCoachProgress }
    | null
  >(null);
  const [pausedToday, setPausedToday] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [showDoneDetail, setShowDoneDetail] = useState(false);
  const voice = useVoiceMemo();
  // 이 화면 진입 1회당 고정 → 네트워크 재시도가 중복 제출이 되지 않는다.
  const [requestId] = useState<string>(() => createRequestId());
  const feedback = useFeedbackForm();
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** 원장님께 기록을 실제로 보냈는지 (완료 화면 문구가 달라진다) */
  const [recordSent, setRecordSent] = useState<boolean>(false);
  // 동작별 완료 — 자동 판정값을 기본으로 두고 설문에서 고칠 수 있다.
  const [manualDone, setManualDone] = useState<Record<string, boolean> | null>(null);
  const [riskNotice, setRiskNotice] = useState<boolean>(false);

  const doneIds = useMemo<string[]>(() => {
    if (!manualDone) return session.completedItemIds;
    return session.items.filter((item) => manualDone[item.id]).map((item) => item.id);
  }, [manualDone, session.completedItemIds, session.items]);

  const toggleItemDone = (itemId: string) => {
    vibrate(8);
    const base =
      manualDone ??
      Object.fromEntries(session.items.map((item) => [item.id, session.completedItemIds.includes(item.id)]));
    setManualDone({ ...base, [itemId]: !base[itemId] });
  };

  const painScoreForSubmit = feedback.mood !== "good" ? feedback.painScore : null;
  const firstPainArea = feedback.mood !== "good" ? feedback.painAreas[0] ?? null : null;
  const showSafetyNotice =
    feedback.mood !== "good" && ((painScoreForSubmit ?? 0) >= 7 || feedback.numbness);

  // 화면 진입 1회 — 체키가 처음 인사('idle')를 튼다.
  useEffect(() => {
    useChekiStore.getState().emit({ type: "enter" });
  }, []);

  // 음성 코치: 버튼 탭(사용자 제스처)에서 오디오를 열고 카운트 클립을 미리 받는다.
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [voiceAudioCtx, setVoiceAudioCtx] = useState<AudioContext | null>(initialAudioCtx);
  const [voicePreparing, setVoicePreparing] = useState<boolean>(false);

  const voiceCoachItems = useMemo<HomeworkItem[]>(() =>
    session.items.map((item) => ({
      ...item,
      // VoiceCoachSession 은 target_reps(문장)로 회차/시간을 판단한다.
      target_reps: item.target_reps ?? (item.reps != null ? `${item.reps}회` : "10회"),
      target_sets: item.sets ?? 3,
      rest_seconds: item.restSec ?? 20,
    })), [session.items]);

  const openVoiceCoach = async () => {
    if (voicePreparing) return;
    // 같은 탭 제스처 안에서 HTML5 <audio> 채널을 즉시 연다.
    // iOS 측면 무음 스위치가 켜져 있어도 카운트·멘트가 들리는 경로다.
    primeMediaChannels();
    setVoicePreparing(true);
    vibrate(12);
    try {
      const ctx = voiceAudioCtx && voiceAudioCtx.state !== "closed" ? voiceAudioCtx : await unlockAudioFromGesture();
      if (ctx && ctx.state === "suspended") {
        // 인앱 브라우저는 resume() 이 영영 안 끝나기도 한다 — 2초에서 끊고 화면은 연다.
        await resumeAudioFromGesture(ctx);
      }
      setVoiceAudioCtx(ctx);
      setStartedAt((current) => current ?? Date.now());
      setPausedToday(false);
      setVoiceOpen(true);
      // 체키 '호루라기' — 운동(카운트) 시작
      useChekiStore.getState().emit({ type: "workoutStart" });
    } finally {
      setVoicePreparing(false);
    }
  };

  const saveProgress = savedProgress.save;
  const handleVoiceProgress = useCallback(
    (next: VoiceCoachProgress) => {
      saveProgress(next);
    },
    [saveProgress],
  );

  const startManual = () => {
    vibrate(10);
    setStartedAt((current) => current ?? Date.now());
    session.begin();
  };

  const estimatedMinutes = Math.max(
    1,
    Math.round(
      session.items.reduce((acc, item) => {
        const sets = Math.max(1, item.sets ?? 1);
        const perSet = estimateItemSetSeconds(item);
        return acc + sets * (perSet + (item.restSec ?? 20));
      }, 0) / 60,
    ),
  );

  const doneStreak = session.state.stage === "done" ? streakAfterToday(progress) : null;
  const doneWeekCount = session.state.stage === "done" ? weekCountAfterToday(progress) : null;
  const elapsedLabel = formatElapsed(startedAt, finishedAt);

  const progressPercent = session.totalSets > 0 ? Math.round((session.completedSets / session.totalSets) * 100) : 100;

  /** 동의 없이 운동만 하고 끝낸다: 서버로 아무것도 보내지 않는다. */
  const handleFinishWithoutRecord = () => {
    savedProgress.clear();
    setFinishedAt((current) => current ?? Date.now());
    session.finish();
    useChekiStore.getState().emit({ type: "submitDone", seed: homework.id });
  };

  const handleSubmit = async () => {
    if (!feedback.mood || submitting) return;
    const memoText = composeMemo(voice.text, deferredNotes);
    setSubmitting(true);
    setSubmitError(null);

    if (onSubmitSurvey) {
      const parsed = submitSurveyInputSchema.safeParse({
        token: homework.token,
        homeworkId: homework.id,
        requestId,
        feel: MOOD_TO_FEEL[feedback.mood],
        mood: feedback.mood,
        items: session.items.map((item) => ({
          itemId: item.id,
          exerciseId: item.exerciseId ?? null,
          completed: doneIds.includes(item.id),
        })),
        painBodyPartId: firstPainArea ? PAIN_AREA_BODY_PART[firstPainArea] ?? null : null,
        painAreaLabels: feedback.mood !== "good" ? feedback.painAreas : [],
        painScore: firstPainArea ? painScoreForSubmit : null,
        numbness: feedback.mood !== "good" ? feedback.numbness : false,
        completedSets: session.completedSets,
        totalSets: Math.max(1, session.totalSets),
        memo: memoText,
      });
      if (!parsed.success) {
        setSubmitError("기록을 다시 확인해주세요");
        setSubmitting(false);
        return;
      }
      try {
        await session.flushLogs();
        const outcome = await onSubmitSurvey(parsed.data);
        if (!outcome.ok) {
          setSubmitError(outcome.message);
          if (outcome.consentRequired) onRequestConsent?.();
          return;
        }
        setRecordSent(true);
        if (outcome.alerts.length > 0 || showSafetyNotice) setRiskNotice(true);
        if (demo) {
          // 체험 모드: 원장 데모(/demo)가 같은 브라우저에서 이어 볼 수 있게 저장한다.
          submitDemoWorkout({
            memberName: member.name,
            requestId,
            feel: MOOD_TO_FEEL[feedback.mood],
            performedOn: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10),
            items: session.items.map((item, index) => ({
              name: item.exerciseName ?? "운동",
              completed: doneIds.includes(item.id),
              // 설문 통증은 한 벌이라 첫 동작 기록에만 붙인다 (서버 submit_workout 과 같은 규칙).
              painBodyPartId: index === 0 && firstPainArea ? PAIN_AREA_BODY_PART[firstPainArea] ?? null : null,
              painScore: index === 0 && firstPainArea ? painScoreForSubmit : null,
              numbness: index === 0 && feedback.mood !== "good" ? feedback.numbness : false,
            })),
            note: memoText,
          });
        }
        vibrate([40, 50, 120]);
        savedProgress.clear();
        setFinishedAt((current) => current ?? Date.now());
        session.finish();
        useChekiStore.getState().emit({ type: "submitDone", seed: homework.id });
      } catch {
        setSubmitError("전송에 실패했어요. 버튼을 한 번 더 눌러주세요");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = submitFeedbackInputSchema.safeParse({
      token: homework.token,
      homeworkId: homework.id,
      requestId,
      completedItemIds: doneIds,
      completedSets: session.completedSets,
      totalSets: Math.max(1, session.totalSets),
      mood: feedback.mood,
      painAreas: feedback.painAreas,
      painScore: feedback.painAreas.length > 0 ? feedback.painScore : null,
      voiceMemoText: memoText,
    });
    if (!parsed.success) {
      setSubmitError("기록을 다시 확인해주세요");
      setSubmitting(false);
      return;
    }
    try {
      await session.flushLogs();
      const outcome = await onSubmitFeedback(parsed.data);
      if (!outcome.ok) {
        setSubmitError(outcome.message);
        if (outcome.consentRequired) onRequestConsent?.();
        return;
      }
      setRecordSent(true);
      vibrate([40, 50, 120]);
      savedProgress.clear();
      setFinishedAt((current) => current ?? Date.now());
      session.finish();
      useChekiStore.getState().emit({ type: "submitDone", seed: homework.id });
    } catch {
      setSubmitError("전송에 실패했어요. 버튼을 한 번 더 눌러주세요");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),16px)] text-[#111111]">
      {/* Header + progress (직접 넘기기 운동·기록 단계) */}
      {(session.state.stage === "workout" || session.state.stage === "feedback") && (
      <header className="mb-5 shrink-0">
        <p className="text-lg font-medium text-[#6B7280]">{member.name}님의 오늘 숙제</p>
        <h1 className="mt-0.5 text-2xl font-bold leading-snug">{homework.title}</h1>
        <div
          className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#F5F6F8]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
        >
          <div
            className="h-full origin-left rounded-full bg-[#111111] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${progressPercent / 100})` }}
          />
        </div>
        <p className="mt-2 text-right text-base font-semibold tabular-nums text-[#6B7280]">
          {session.completedSets} / {session.totalSets}세트
        </p>
        {session.hasSyncError && (
          <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-[#F5F6F8] px-3 py-2 text-sm text-[#4B5563]">
            <WifiOff className="size-4 shrink-0" />
            인터넷이 불안정해요. 기록은 자동으로 다시 보낼게요.
          </p>
        )}
      </header>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {session.state.stage === "summary" && (
          <motion.section
            key="summary"
            className="flex flex-1 flex-col"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: -72 }}
            transition={PAGE_TRANSITION}
          >
            <h1 className="text-[22px] font-bold tracking-tight">운동숙제</h1>
            {loop?.nextLesson && recordingEnabled && (
              <div className="mt-3">
                <PrecheckCard token={homework.token} nextLesson={loop.nextLesson} demo={demo} />
              </div>
            )}
            <div className="mt-5">
              <BuddySays>
                {pausedToday || savedProgress.saved ? (
                  <>
                    여기까지 저장해 뒀어요.
                    <br />
                    시작하면 멈춘 곳부터 이어서 할게요.
                  </>
                ) : (
                  <>
                    {givenName(member.name)}님, 오늘은 {session.items.length}개 동작이에요.
                    <br />
                    시작하면 하나, 둘 세어드릴게요.
                  </>
                )}
              </BuddySays>
            </div>

            {homework.why && (
              <div className="mt-4 rounded-2xl border border-[#E8EAED] px-4 py-3">
                <p className="line-clamp-3 text-[15px] leading-relaxed text-[#374151]">
                  <span className="mr-1.5 font-bold text-[#111111]">원장님 한마디</span>
                  {homework.why}
                </p>
              </div>
            )}

            {loop?.trainerComment && (
              <div className="mt-2 rounded-2xl bg-[#F5F6F8] px-4 py-3">
                <p className="text-[12px] font-bold text-[#6B7280]">
                  지난번 원장님 확인
                  {loop.trainerComment.performedOn ? ` · ${loop.trainerComment.performedOn.slice(5).replace("-", "/")}` : ""}
                </p>
                <p className="mt-1 text-[15px] leading-relaxed text-[#111111]">“{loop.trainerComment.text}”</p>
              </div>
            )}

            <div className="mt-7 flex items-baseline justify-between">
              <h2 className="text-[20px] font-bold">오늘 운동</h2>
              <span className="text-[14px] font-medium text-[#4B5563]">
                {session.items.length}개 동작 · 약 {estimatedMinutes}분
              </span>
            </div>

            <ul className="-mx-5 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2" aria-label="오늘 운동 목록">
              {session.items.map((item, index) => {
                const done = savedProgress.saved?.completedItemIds.includes(item.id) ?? false;
                const amount = formatHomeworkItemAmount(item);
                return (
                  <li key={item.id} className="w-[78%] shrink-0 snap-start rounded-[20px] border border-[#E8EAED] p-3">
                    <p className="mb-2 text-xs font-semibold tabular-nums text-[#4B5563]">
                      {String(index + 1).padStart(2, "0")} / {String(session.items.length).padStart(2, "0")}
                    </p>
                    <ExerciseMedia item={item} />
                    <div className="mt-3 flex items-center gap-3">
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full",
                          done ? "bg-[#111111] text-white" : "border-2 border-[#C9CDD2]",
                        )}
                        aria-hidden
                      >
                        {done ? "✓" : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span data-cheki-avoid className="block truncate text-[17px] font-bold">{item.exerciseName}</span>
                        <span data-cheki-avoid className="block text-[14px] text-[#4B5563]">
                          {amount ? `${amount} × ` : ""}
                          {Math.max(1, item.sets ?? 1)}세트
                        </span>
                      </span>
                      {done && <span className="text-[13px] font-semibold text-[#374151]">완료</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {session.items.length > 1 && (
              <p className="mt-1 text-[13px] text-[#4B5563]">좌우로 밀어 동작을 확인하세요</p>
            )}

            <div className="mt-auto space-y-1 pt-8">
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => void openVoiceCoach()}
                disabled={voicePreparing}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] text-[18px] font-bold text-white disabled:opacity-70"
              >
                {voicePreparing ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
                {voicePreparing ? "소리 준비 중…" : savedProgress.saved ? "이어서 시작하기" : "시작하기"}
              </motion.button>
              <button
                type="button"
                onClick={startManual}
                className="min-h-11 w-full text-[14px] font-semibold text-[#374151]"
              >
                소리 없이 직접 넘길게요
              </button>
            </div>
          </motion.section>
        )}
        {session.state.stage === "workout" && session.currentItem && (
          <motion.section
            key={`workout-${session.currentItem.id}`}
            className="flex flex-1 flex-col"
            initial={{ x: 72, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -72, opacity: 0 }}
            transition={PUSH_TRANSITION}
          >
            <ExerciseCard
              item={session.currentItem}
              index={session.state.index}
              total={session.items.length}
              doneSets={session.state.setIndex}
            />

            <button
              type="button"
              onClick={() => void openVoiceCoach()}
              disabled={voicePreparing}
              className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-[#E8EAED] bg-white px-4 py-3 text-left transition-transform duration-150 active:scale-[0.98]"
            >
              {voicePreparing ? (
                <Loader2 className="size-5 shrink-0 animate-spin text-[#111111]" />
              ) : (
                <Volume2 className="size-5 shrink-0 text-[#111111]" />
              )}
              <span className="min-w-0">
                <span className="block text-lg font-bold leading-tight text-[#111111]">
                  {voicePreparing ? "소리 준비 중…" : "음성 코치로 시작하기"}
                </span>
                <span className="block text-sm font-medium text-[#6B7280]">
                  하나, 둘, 셋 자동 카운트와 코칭 멘트를 소리로 들으며 해요
                </span>
              </span>
            </button>

            <div className="mt-auto pt-6">
              <AnimatePresence mode="wait" initial={false}>
                {session.state.phase.kind === "rest" ? (
                  <motion.div
                    key="rest"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={PAGE_TRANSITION}
                  >
                    <RestCountdown
                      remainingSec={session.restRemainingSec}
                      progress={session.restProgress}
                      nextSet={session.state.setIndex + 1}
                      onSkip={session.skipRest}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key={`cta-${session.state.setIndex}`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={PAGE_TRANSITION}
                  >
                    <PulseButton onPress={session.completeSet}>
                      {ctaLabel(session.currentItem, session.state.setIndex, session.state.index === session.items.length - 1)}
                    </PulseButton>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}

        {session.state.stage === "feedback" && !recordingEnabled && (
          <motion.section
            key="feedback-no-consent"
            className="flex flex-1 flex-col"
            initial={{ x: 72, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -72, opacity: 0 }}
            transition={PUSH_TRANSITION}
          >
            <BuddySays>수고했어요! 오늘 운동은 여기까지예요.</BuddySays>
            <h2 className="mt-6 text-[26px] font-bold leading-snug">운동만 하고 끝낼까요?</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-[#374151]">
              건강정보 동의 없이 운동만 하셨어요. 느낌이나 통증은 원장님께 전달되지 않아요. 전달하고 싶으시면 동의하고
              기록을 보내실 수 있어요.
            </p>
            <div className="mt-auto space-y-2 pt-8">
              <PulseButton onPress={() => onRequestConsent?.()}>동의하고 기록 보내기</PulseButton>
              <button
                type="button"
                onClick={handleFinishWithoutRecord}
                className="flex min-h-14 w-full items-center justify-center rounded-2xl text-[16px] font-semibold text-[#6B7280] transition-colors active:bg-[#F5F6F8]"
              >
                기록 없이 끝낼게요
              </button>
            </div>
          </motion.section>
        )}

        {session.state.stage === "feedback" && recordingEnabled && (
          <motion.section
            key="feedback"
            className="flex flex-1 flex-col"
            initial={{ x: 72, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -72, opacity: 0 }}
            transition={PUSH_TRANSITION}
          >
            <BuddySays>수고했어요! 오늘 운동은 어땠는지 알려주세요. 원장님께 그대로 전해드릴게요.</BuddySays>
            <h2 className="mt-6 text-[26px] font-bold leading-snug">오늘 운동, 어떠셨어요?</h2>

            {/* 동작별 완료 — 기본은 실제로 끝낸 동작, 잘못되었으면 직접 고친다 */}
            <div className="mt-4 space-y-1.5">
              <p className="text-[13px] font-bold text-[#6B7280]">오늘 한 동작</p>
              <ul className="space-y-1.5">
                {session.items.map((item) => {
                  const done = doneIds.includes(item.id);
                  return (
                    <li key={item.id} className="flex items-center gap-3 rounded-2xl bg-[#F5F6F8] px-3.5 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{item.exerciseName}</span>
                      <div className="flex shrink-0 gap-1" role="radiogroup" aria-label={`${item.exerciseName} 완료 여부`}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={done}
                          onClick={() => {
                            if (!done) toggleItemDone(item.id);
                          }}
                          className={cn(
                            "min-h-11 rounded-xl px-3 text-[13px] font-bold transition-transform active:scale-95",
                            done ? "bg-[#111111] text-white" : "bg-white text-[#6B7280]",
                          )}
                        >
                          완료
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!done}
                          onClick={() => {
                            if (done) toggleItemDone(item.id);
                          }}
                          className={cn(
                            "min-h-11 rounded-xl px-3 text-[13px] font-bold transition-transform active:scale-95",
                            !done ? "bg-white text-[#111111] ring-2 ring-[#111111]" : "bg-white text-[#6B7280]",
                          )}
                        >
                          못함
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3" role="radiogroup" aria-label="운동 후 느낌">
              {MOOD_OPTIONS.map((option) => {
                const active = feedback.mood === option.value;
                return (
                  <motion.button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => feedback.selectMood(option.value)}
                    whileTap={{ scale: PRESS_SCALE }}
                    animate={{ scale: active ? 1.04 : 1 }}
                    transition={POP_SPRING}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-3xl border-2 py-5 transition-colors",
                      active ? "border-[#111111] bg-white" : "border-[#E8EAED] bg-white",
                    )}
                  >
                    <span className="text-[56px] leading-none" aria-hidden>
                      {option.emoji}
                    </span>
                    <span className={cn("text-lg font-bold", active ? "text-[#111111]" : "text-[#4B5563]")}>
                      {option.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence initial={false}>
              {feedback.mood !== null && feedback.mood !== "good" && (
                <motion.div
                  key="pain"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={PAGE_TRANSITION}
                >
                  <p className="mb-3 mt-7 text-xl font-bold">불편한 곳을 눌러주세요</p>
                  <div className="grid grid-cols-4 gap-2.5">
                    {PAIN_AREAS.map((area) => {
                      const active = feedback.painAreas.includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          aria-pressed={active}
                          onClick={() => feedback.togglePainArea(area)}
                          className={cn(
                            "h-16 rounded-2xl border-2 text-lg font-bold transition-[transform,color,background-color,border-color] duration-150 active:scale-95",
                            active ? "border-rose-500 bg-rose-50 text-rose-600" : "border-[#E8EAED] text-[#4B5563]",
                          )}
                        >
                          {area}
                        </button>
                      );
                    })}
                  </div>

                  {feedback.painAreas.length > 0 && (
                    <>
                      <p className="mb-3 mt-6 text-xl font-bold">얼마나 아프세요?</p>
                      <div className="grid grid-cols-6 gap-2">
                        {PAIN_SCORES.map((score) => {
                          const active = feedback.painScore === score;
                          return (
                            <button
                              key={score}
                              type="button"
                              aria-pressed={active}
                              aria-label={`${score}점`}
                              onClick={() => feedback.selectPainScore(score)}
                              className={cn(
                                "h-16 rounded-xl border-2 text-lg font-bold tabular-nums transition-[transform,color,background-color,border-color] duration-150 active:scale-95",
                                active ? "border-rose-500 bg-rose-500 text-white" : "border-[#E8EAED] text-[#4B5563]",
                              )}
                            >
                              {score}
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-1.5 flex justify-between text-sm text-[#6B7280]">
                        <span>0 안 아픔</span>
                        <span>10 매우 아픔</span>
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    role="switch"
                    aria-checked={feedback.numbness}
                    onClick={() => {
                      vibrate(8);
                      feedback.setNumbness(!feedback.numbness);
                    }}
                    className={cn(
                      "mt-5 flex min-h-14 w-full items-center justify-between rounded-2xl border-2 px-4 text-left transition-transform active:scale-[0.99]",
                      feedback.numbness ? "border-rose-400 bg-rose-50" : "border-[#E8EAED] bg-white",
                    )}
                  >
                    <span className="text-[15px] font-bold text-[#111111]">저려요 (손·발이 저리거나 감각이 이상해요)</span>
                    <span
                      className={cn(
                        "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                        feedback.numbness ? "bg-rose-500" : "bg-[#E8EAED]",
                      )}
                      aria-hidden
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-6 rounded-full bg-white shadow-sm transition-transform",
                          feedback.numbness ? "translate-x-[22px]" : "translate-x-0.5",
                        )}
                      />
                    </span>
                  </button>

                  {showSafetyNotice && (
                    <p
                      role="alert"
                      className="mt-3 rounded-2xl bg-rose-600 px-4 py-3.5 text-[15px] font-bold leading-relaxed text-white"
                    >
                      지금은 운동을 멈춰주세요. 통증이 심하거나 저림이 있으면 즉시 중단하고 의료기관 진료를 권고합니다.
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <VoiceMemo voice={voice} />

            <div className="mt-auto pt-8">
              {submitError && (
                <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-4 py-3 text-base font-medium text-rose-700">
                  {submitError}
                </p>
              )}
              <PulseButton onPress={handleSubmit} disabled={!feedback.mood || submitting}>
                {submitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-6 animate-spin" />
                    보내는 중…
                  </span>
                ) : feedback.mood ? (
                  "선생님께 보내기"
                ) : (
                  "느낌을 먼저 골라주세요"
                )}
              </PulseButton>
            </div>
          </motion.section>
        )}

        {session.state.stage === "done" && (
          <motion.section
            key="done"
            className="flex flex-1 flex-col text-center"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={CARD_SPRING}
          >
            <div className="flex flex-1 flex-col items-center justify-center">
              <div className="flex items-end gap-3">
                <PencilBuddy size={84} />
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={POP_SPRING}
                  className="relative flex size-[104px] items-center justify-center rounded-full bg-[#111111] text-white"
                >
                  <Flame className="size-12" strokeWidth={1.8} aria-hidden />
                  {doneStreak !== null && (
                    <motion.span
                      initial={{ scale: 0, y: 6 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={POP_SPRING}
                      className="absolute -right-2 -top-1 rounded-full border-2 border-[#111111] bg-white px-2 py-0.5 text-[13px] font-bold text-[#111111]"
                    >
                      +1
                    </motion.span>
                  )}
                </motion.div>
              </div>
              <h2 className="mt-7 text-[40px] font-bold leading-none tracking-tight">
                {doneStreak !== null ? `${doneStreak}일째!` : "오늘 숙제 끝!"}
              </h2>
              <p className="mt-3 text-[18px] leading-relaxed text-[#374151]">
                {doneStreak !== null && doneStreak > 1
                  ? `어제의 ${givenName(member.name)}님보다 낫네요.`
                  : `수고하셨어요, ${givenName(member.name)}님.`}
              </p>
              <p className="mt-3 text-[15px] font-medium tabular-nums text-[#4B5563]">
                {elapsedLabel ? `오늘 ${elapsedLabel}` : `오늘 ${session.completedSets}세트`}
                {doneWeekCount !== null ? ` · 이번 주 ${doneWeekCount}회` : ""}
              </p>
              <button
                type="button"
                onClick={() => setShowDoneDetail((open) => !open)}
                aria-expanded={showDoneDetail}
                className="mt-4 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-[#111111]"
              >
                오늘 기록 자세히 보기
                <ChevronDown className={cn("size-4 transition-transform", showDoneDetail && "rotate-180")} aria-hidden />
              </button>
              {showDoneDetail && (
                <ul className="mt-2 w-full space-y-2 text-left">
                  {session.items.map((item) => {
                    const doneItem = session.completedItemIds.includes(item.id);
                    return (
                      <li key={item.id} className="flex items-center justify-between rounded-2xl bg-[#F5F6F8] px-4 py-3">
                        <span className="text-[15px] font-semibold">{item.exerciseName}</span>
                        <span className="text-[13px] font-semibold text-[#374151]">{doneItem ? "완료" : "다음에"}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <p className="pb-2 text-[14px] font-medium text-[#374151]">
              {recordSent ? "이번 기록은 원장님께 전달됐어요" : "건강정보 동의가 없어 기록은 전달되지 않았어요"}
            </p>
            {riskNotice && (
              <p className="mx-1 mb-2 rounded-2xl bg-rose-50 px-4 py-3 text-left text-[13px] font-semibold leading-relaxed text-rose-700">
                통증·저림 기록을 원장님께 그대로 전했어요. 통증이 계속되면 운동을 쉬고 의료기관 진료를 권고합니다.
              </p>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {voiceOpen && (
        <VoiceCoachSession
          items={voiceCoachItems}
          audioCtx={voiceAudioCtx}
          startAt={savedProgress.saved}
          onProgress={handleVoiceProgress}
          renderMedia={(item) => <ExerciseMedia item={item} />}
          mascot={<PencilBuddy size={72} />}
          onReportIssue={(snapshot) => setSheet({ kind: "issue", progress: snapshot })}
          onLater={(snapshot) => setSheet({ kind: "later", progress: snapshot })}
          overlay={(controls) =>
            sheet?.kind === "issue" ? (
              <IssueSheet
                token={homework.token}
                item={session.items[sheet.progress.itemIndex] ?? null}
                onResume={() => {
                  setSheet(null);
                  controls.resume();
                }}
                onSkipToNextItem={() => {
                  setSheet(null);
                  controls.skipToNextItem();
                }}
                onDeferred={(line) => setDeferredNotes((current) => [...current, line])}
              />
            ) : sheet?.kind === "later" ? (
              <LaterSheet
                items={session.items}
                progress={sheet.progress}
                onContinue={() => {
                  setSheet(null);
                  controls.resume();
                }}
                onEndToday={() => {
                  savedProgress.save(sheet.progress);
                  setSheet(null);
                  setVoiceOpen(false);
                  setPausedToday(true);
                }}
              />
            ) : null
          }
          onSetComplete={(coachItem, setNumber, totalSets) => {
            session.logSet({
              token: homework.token,
              homeworkId: homework.id,
              itemId: coachItem.id,
              setNumber,
              totalSets,
              completedAt: new Date().toISOString(),
            });
          }}
          onClose={() => {
            setSheet(null);
            setVoiceOpen(false);
          }}
          onFinished={(summary) => {
            setSheet(null);
            setVoiceOpen(false);
            setFinishedAt(Date.now());
            session.finishFromVoice(summary ?? { itemIds: [], sets: 0 });
          }}
        />
      )}

      {/* 화면 하나에 체키는 하나만 — 아래 버튼을 가리지 않는 모서리 배회 */}
      <FloatingCheki
        scale={2}
        layoutKey={voiceOpen ? "coach" : session.state.stage}
        keepVisible={voiceOpen}
        hidden={sheet !== null}
      />
    </main>
  );
}

/** '김민지' → '민지' (Figma 말투) */
function givenName(name: string): string {
  const trimmed = name.trim();
  return /^[가-힣]{3,4}$/.test(trimmed) ? trimmed.slice(1) : trimmed;
}

/** 회원 메모 + 즉시 저장하지 못한 운동 중 기록을 마지막 제출 메모로 합친다 (500자 제한) */
function composeMemo(text: string, deferred: string[]): string | null {
  const parts = [...deferred, text.trim()].filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(" / ").slice(0, 500);
}

function formatElapsed(startedAt: number | null, finishedAt: number | null): string | null {
  if (!startedAt || !finishedAt || finishedAt <= startedAt) return null;
  const totalSec = Math.round((finishedAt - startedAt) / 1000);
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return minutes > 0 ? `${minutes}분 ${seconds}초` : `${seconds}초`;
}

function ctaLabel(item: HomeworkItem, setIndex: number, isLastItem: boolean): string {
  const setNumber = setIndex + 1;
  const sets = Math.max(1, item.sets ?? 1);
  if (setNumber < sets) return `${setNumber}세트 완료! 쉬기`;
  return isLastItem ? `${setNumber}세트 완료! 마무리` : `${setNumber}세트 완료! 다음 운동`;
}

function ExerciseCard({
  item,
  index,
  total,
  doneSets,
}: {
  item: HomeworkItem;
  index: number;
  total: number;
  doneSets: number;
}) {
  const sets = Math.max(1, item.sets ?? 1);
  const amount = formatHomeworkItemAmount(item);

  return (
    <div>
      <ExerciseMedia item={item} />

      <p className="mt-5 text-base font-semibold text-[#6B7280]">
        운동 {index + 1} / {total}
      </p>
      <h2 className="mt-1 text-[30px] font-bold leading-tight">{item.exerciseName}</h2>
      <p className="mt-2 text-xl font-semibold text-[#4B5563]">
        {amount ? `${amount} × ` : ""}
        {sets}세트
      </p>
      {item.cue && <p className="mt-3 text-lg leading-relaxed text-[#4B5563]">{item.cue}</p>}

      <div className="mt-5 flex gap-2.5" aria-label={`${sets}세트 중 ${doneSets}세트 완료`}>
        {Array.from({ length: sets }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-3 flex-1 rounded-full transition-colors duration-300",
              i < doneSets ? "bg-[#111111]" : i === doneSets ? "bg-[#C9CDD2]" : "bg-[#F5F6F8]",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function ExerciseMedia({ item }: { item: HomeworkItem }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // 동작이 바뀌면 오류 상태가 자동 초기화되도록 "어느 미디어에서 실패했는지"를 기억한다.
  const [failedSource, setFailedSource] = useState<string | null>(null);

  // 미디어는 서버(app/h/[token]/page.tsx)가 운동명·스냅샷으로 이미 해석해 내려준다.
  // 같은 해석을 브라우저에서 반복하면 1,334종 마스터 DB 가 회원 번들에 실려 첫 로딩이 느려지므로 하지 않는다.
  const mediaUrl = item.mediaUrl ?? undefined;
  const mediaSourceKey = `${item.id}|${mediaUrl ?? ""}`;
  const loadError = failedSource === mediaSourceKey;
  const isVideo = Boolean(
    !loadError &&
      mediaUrl &&
      (item.mediaType === "video" || mediaUrl.endsWith(".mp4") || mediaUrl.endsWith(".webm"))
  );
  const isImageOrGif = Boolean(
    !loadError &&
      mediaUrl &&
      !isVideo &&
      (item.mediaType === "image" ||
        mediaUrl.endsWith(".gif") ||
        mediaUrl.endsWith(".jpg") ||
        mediaUrl.endsWith(".png") ||
        mediaUrl.endsWith(".svg") ||
        mediaUrl.includes("github") ||
        mediaUrl.includes("jsdelivr"))
  );
  const posterUrl = item.posterUrl;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideo) return;
    video.muted = true;
    const playPromise = video.play();
    playPromise.catch(() => {
      // 저전력 모드 등 자동재생 차단 시 안전하게 유지
    });
  }, [item.id, isVideo]);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#F5F6F8] border border-[#E8EAED] flex items-center justify-center">
      {isVideo ? (
        <video
          key={item.id}
          ref={videoRef}
          src={mediaUrl}
          poster={posterUrl ?? undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          className="h-full w-full object-cover"
          aria-label={`${item.exerciseName} 동작 영상`}
          onError={() => setFailedSource(mediaSourceKey)}
        />
      ) : isImageOrGif ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={item.id}
          src={mediaUrl}
          alt={`${item.exerciseName} 동작 가이드`}
          className="h-full w-full object-cover"
          loading="eager"
          onError={() => setFailedSource(mediaSourceKey)}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-[#6B7280]">
          <Dumbbell className="size-16 text-[#C9CDD2] stroke-[1.5]" />
          <p className="text-xs font-medium text-[#6B7280]">정확한 호흡과 코어 정렬에 집중해 주세요</p>
        </div>
      )}

      {/* GitHub 오픈소스 운동 가이드 실시간 배지 */}
      {mediaUrl && !loadError && (
        <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-[#111111]/60 px-2.5 py-1 text-[12px] font-semibold text-white">
          <Repeat className="size-3.5" aria-hidden />
          <span>기본 영상</span>
        </div>
      )}
    </div>
  );
}

function PulseButton({
  children,
  onPress,
  disabled = false,
}: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  const [pulseKey, setPulseKey] = useState<number>(0);

  const handleClick = () => {
    if (disabled) return;
    setPulseKey((k) => k + 1);
    onPress();
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: PRESS_SCALE }}
      transition={POP_SPRING}
      className="relative flex h-16 w-full items-center justify-center rounded-2xl bg-[#2563EB] text-[22px] font-bold text-white disabled:bg-[#ECEEF1] disabled:text-[#6B7280]"
    >
      {pulseKey > 0 && (
        <motion.span
          key={pulseKey}
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl bg-[#2563EB]"
          initial={{ scale: 1, opacity: 0.45 }}
          animate={{ scale: 1.12, opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
        />
      )}
      <span className="relative">{children}</span>
    </motion.button>
  );
}

function RestCountdown({
  remainingSec,
  progress,
  nextSet,
  onSkip,
}: {
  remainingSec: number;
  progress: number;
  nextSet: number;
  onSkip: () => void;
}) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col items-center">
      <div className="relative size-40">
        <svg viewBox="0 0 128 128" className="size-full -rotate-90">
          <circle cx="64" cy="64" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="10" />
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="#2563EB"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * progress}
            style={{ transition: "stroke-dashoffset 200ms linear" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl font-bold tabular-nums">{remainingSec}</span>
          <span className="text-base text-[#6B7280]">초 쉬기</span>
        </div>
      </div>
      <p className="mt-3 text-lg font-semibold text-[#4B5563]">숨 고르고 {nextSet}세트 준비해요</p>
      <button
        type="button"
        onClick={onSkip}
        className="mt-4 h-16 w-full rounded-2xl bg-[#F5F6F8] text-xl font-bold text-[#111111] transition-transform duration-150 active:scale-[0.97]"
      >
        바로 {nextSet}세트 시작
      </button>
    </div>
  );
}

function VoiceMemo({ voice }: { voice: ReturnType<typeof useVoiceMemo> }) {
  const recording = voice.status === "recording";
  const supported = voice.status !== "unsupported";

  return (
    <div className="mt-8">
      <p className="mb-3 text-xl font-bold">선생님께 하고 싶은 말 (선택)</p>

      {supported && (
        <div className="mb-3 flex items-center gap-4">
          <motion.button
            type="button"
            onClick={voice.toggle}
            whileTap={{ scale: 0.92 }}
            aria-label={recording ? "말하기 멈추기" : "말로 남기기 시작"}
            className={cn(
              "relative flex size-[88px] shrink-0 items-center justify-center rounded-full text-white transition-colors",
              recording ? "bg-red-600" : "bg-[#111111]",
            )}
          >
            {recording && (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-red-600"
                animate={{ scale: [1, 1.25], opacity: [0.5, 0] }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" }}
              />
            )}
            {recording ? <Square className="relative size-8 fill-current" /> : <Mic className="relative size-10" />}
          </motion.button>
          <div className="min-w-0">
            <p className="text-lg font-semibold text-[#111111]">
              {recording ? `듣고 있어요… ${voice.elapsedSec}초` : "버튼을 누르고 말씀하세요"}
            </p>
            <p className={cn("text-base", voice.errorMessage ? "text-rose-600" : "text-[#6B7280]")}>
              {voice.errorMessage ?? (recording ? "다 말하면 한 번 더 눌러주세요" : "말한 내용이 아래 칸에 적혀요")}
            </p>
          </div>
        </div>
      )}

      <label htmlFor="voice-memo-text" className="sr-only">
        선생님께 남길 말
      </label>
      <textarea
        id="voice-memo-text"
        value={voice.interim ? `${voice.text}${voice.text ? " " : ""}${voice.interim}` : voice.text}
        onChange={(event) => voice.setText(event.target.value)}
        readOnly={recording}
        rows={3}
        maxLength={500}
        placeholder={
          supported
            ? "말한 내용을 확인하고 고칠 수 있어요"
            : "키보드의 🎤 마이크 버튼을 누르면 말로 입력할 수 있어요"
        }
        className="w-full resize-none rounded-2xl border border-transparent bg-[#F5F6F8] px-4 py-3 text-lg leading-relaxed text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#111111] focus:bg-white focus:outline-none"
      />
      {voice.text && !recording && (
        <button
          type="button"
          onClick={voice.reset}
          className="mt-2 flex min-h-11 items-center gap-1.5 text-base font-semibold text-[#6B7280]"
        >
          <RotateCcw className="size-4" />
          지우고 다시 하기
        </button>
      )}
    </div>
  );
}

export default MemberHomeworkClient;
