"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { normalizeCoachItem } from "@/lib/coach";
import { tempoSecondsForExercise } from "@/lib/exercises/demo-exercise-meta";
import { resolveCoachingCues, isCoachingBeat, DEFAULT_COACHING_CUES } from "@/lib/voice-coach/coaching-cues";
import {
  loadCountAudio,
  playCountAudio,
  stopCountAudio,
  type CountAudioBank,
} from "@/lib/voice-coach/count-audio";
import {
  NEXT_GENERIC_CUE_TEXT,
  cueClipKey,
  loadCueAudio,
  nextExerciseCueText,
  playCueAudio,
  remainingCueText,
  spokenExerciseName,
  type CueAudioBank,
} from "@/lib/voice-coach/cue-audio";
import {
  hasMediaChannels,
  playCountClips,
  playCueClip,
  primeMediaChannels,
  stopCountMedia,
  stopCueMedia,
} from "@/lib/voice-coach/media-audio";
import {
  createVoiceLogger,
  readVoiceExperimentConfig,
  type OutputKind,
  type VoiceExperimentConfig,
  type VoiceLogger,
  type VoiceRequestHandle,
  voiceLogStorageFor,
} from "@/lib/voice-coach/voice-log";
import type { HomeworkItem, VoiceCoachSummary } from "@/lib/types";
import { useChekiStore } from "@/stores/cheki-store";
import { VoiceExperimentPanel } from "./VoiceExperimentPanel";

type BeepKind = "start" | "tick" | "rest" | "done";
type CoachPhase = "ready" | "work" | "rest" | "prepare";
type CountAudioStatus = "idle" | "loading" | "ready" | "unavailable";
const SIDE_PREPARATION_SECONDS = 3;
/** 코칭 멘트는 카운트 클립이 끝난 뒤에 말한다(두 소리가 겹치지 않게). */
const COACHING_VOICE_DELAY_MS = 620;
/** 휴식 안내("휴식 N초입니다") 뒤 "다음은 OO입니다" 까지의 간격 */
const REST_NEXT_VOICE_DELAY_MS = 2200;
const COACHING_BADGE_MS = 2600;
/** 템포 3초 이상 반복 동작: 코칭 멘트는 카운트 클립(약 0.5초)이 끝난 뒤 1.1초에 말한다. 그보다 빠르면 화면에만. */
const REP_COACHING_VOICE_DELAY_MS = 1100;
const REP_COACHING_VOICE_MIN_TEMPO_SECONDS = 2.5;
/** 세트 시작 전 준비(7초): 동작 이름(0초) → 코칭 멘트(1.8초) → 셋·둘·하나 → 시작("하나"). 누르자마자 운동이 시작되지 않게. */
const GET_READY_SECONDS = 7;
const QUICK_GET_READY_SECONDS = 5;
/** 이름 클립이 없을 때 "다음 동작입니다" 뒤 이름까지 */
const REST_NAME_AFTER_GENERIC_MS = 1500;
/** 버티기가 끝난 직후 마지막 숫자와 휴식 안내가 겹치지 않게 */
const REST_VOICE_LEAD_MS = 700;
/** 발표 영상 녹화용 빠른 시연(URL `quick=1`): 휴식·반복·버티기를 줄인다. 템포(1회당 초)는 그대로. */
const QUICK_REST_SECONDS = 5;
const QUICK_REPS = 3;
const QUICK_HOLD_SECONDS = 5;

function cancelSpeech() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    // Speech support is optional; stopping the timer must still succeed.
  }
}

export async function resumeAudioFromGesture(ctx: AudioContext | null): Promise<boolean> {
  if (!ctx || ctx.state === "closed") return false;
  if (ctx.state === "running") return true;
  let timeout: number | undefined;
  try {
    // Some in-app browsers leave resume pending while audio is blocked.
    return await Promise.race([
      ctx.resume().then(() => ctx.state === "running"),
      new Promise<boolean>((resolve) => {
        timeout = window.setTimeout(() => resolve(false), 2000);
      }),
    ]);
  } catch {
    return false;
  } finally {
    if (timeout !== undefined) window.clearTimeout(timeout);
  }
}

function playBeep(ctx: AudioContext, kind: BeepKind) {
  const now = ctx.currentTime;
  const beep = (freq: number, when: number, dur: number, gain = 0.12) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + dur);
  };

  if (kind === "start") beep(880, now, 0.16, 0.14);
  else if (kind === "tick") beep(660, now, 0.05, 0.1);
  else if (kind === "rest") beep(220, now, 0.22, 0.12);
  else {
    beep(523.25, now, 0.14, 0.12);
    beep(659.25, now + 0.14, 0.14, 0.12);
    beep(783.99, now + 0.28, 0.22, 0.14);
  }
}

/** 실험 로그용 말하기 합성 훅 (재생 동작은 그대로, 시작·실패만 듣는다) */
interface SpeechHooks {
  onStart?: () => void;
  onError?: (error: string) => void;
}

/** 말하기를 요청했으면 true. 합성을 못 쓰는 환경이면 false. */
function speakCue(text: string, cancelPending = true, hooks?: SpeechHooks): boolean {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) return false;
  try {
    if (cancelPending) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.trim());
    u.lang = "ko-KR";
    u.rate = 0.95;
    if (hooks?.onStart) u.onstart = () => hooks.onStart?.();
    if (hooks?.onError) {
      u.onerror = (event) => hooks.onError?.(String((event as SpeechSynthesisErrorEvent).error ?? "error"));
    }
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    // TTS is optional
    return false;
  }
}

function speechHooks(handle: VoiceRequestHandle | null): SpeechHooks | undefined {
  if (!handle) return undefined;
  return {
    onStart: () => handle.played("tts"),
    onError: (error) => handle.failed(error === "canceled" || error === "interrupted" ? "canceled" : "error"),
  };
}

const KOREAN_REP_COUNTS = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

/** 카운트 오디오를 못 쓸 때만 쓰는 폴백. */
function speakRepCount(count: number, cancelPending = false, hooks?: SpeechHooks): boolean {
  return speakCue(KOREAN_REP_COUNTS[count] ?? String(count), cancelPending, hooks);
}

const DISABLED_EXPERIMENT: VoiceExperimentConfig = {
  enabled: false,
  voice: "on",
  forceTts: false,
  beep: "on",
  output: "unknown",
  tag: null,
  browser: "other",
  os: "other",
  quick: false,
  pick: null,
};

function readExperimentFromLocation(): VoiceExperimentConfig {
  try {
    if (typeof window === "undefined") return DISABLED_EXPERIMENT;
    return readVoiceExperimentConfig(window.location.search, window.navigator?.userAgent ?? "");
  } catch {
    return DISABLED_EXPERIMENT;
  }
}

const OUTPUT_CHOICES: { value: OutputKind; label: string }[] = [
  { value: "speaker", label: "폰 스피커" },
  { value: "bluetooth", label: "블루투스" },
  { value: "wired", label: "유선" },
  { value: "unknown", label: "모름" },
];

/**
 * 제스처 안에서 동기적으로 호출해야 하는 무음 펄스.
 * iOS 는 `await` 뒤에 시작한 오디오를 사용자 제스처로 인정하지 않는다.
 */
function pulseSilent(ctx: AudioContext): void {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // AudioBuffer 를 못 만드는 브라우저 — 아래 resume 경로만 쓴다.
  }
}

export async function unlockAudioFromGesture(): Promise<AudioContext | null> {
  // 1) 같은 제스처 안에서 HTML5 <audio> 채널을 먼저 연다.
  //    iOS 측면 무음 스위치가 켜져 있어도 이 채널은 들린다(미디어 재생 카테고리).
  primeMediaChannels();
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  let ctx: AudioContext | null = null;
  try {
    ctx = new AC();
    // 2) resume() 을 기다리기 전에 무음 소스를 동기로 재생해 세션을 연다.
    pulseSilent(ctx);
    if (!(await resumeAudioFromGesture(ctx))) return ctx;
    pulseSilent(ctx);
  } catch {
    // continue
  }
  try {
    const u = new SpeechSynthesisUtterance("\u200b");
    u.volume = 0;
    window.speechSynthesis?.speak(u);
  } catch {
    // optional
  }
  return ctx;
}

/** 음성 코치가 끝났을 때 회원 기록에 넘기는 요약. */
export type { VoiceCoachSummary };

/** 진행 위치 (이어하기·'좀 있다 할게요' 저장용) */
export interface VoiceCoachProgress {
  itemIndex: number;
  setIndex: number;
  completedItemIds: string[];
  completedSets: number;
}

/** 위에 띄운 시트가 코치를 다시 움직일 때 쓰는 손잡이 */
export interface VoiceCoachControls {
  pause: () => void;
  resume: () => void;
  skipToNextItem: () => void;
  finish: () => void;
}

interface VoiceCoachSessionProps {
  items: HomeworkItem[];
  audioCtx: AudioContext | null;
  onClose: () => void;
  onFinished: (summary?: VoiceCoachSummary) => void;
  /** 세트 1회 완료를 회원 기록으로 남길 때 (선택) */
  onSetComplete?: (item: HomeworkItem, setNumber: number, totalSets: number) => void;
  /** 이어하기 시작 위치 (선택, 기본 처음부터) */
  startAt?: VoiceCoachProgress | null;
  /** 진행 위치가 바뀔 때마다 알려준다 (선택, 기기에 저장용) */
  onProgress?: (progress: VoiceCoachProgress) => void;
  /** '아파요 · 질문' — 코치를 멈춘 뒤 부른다 (선택) */
  onReportIssue?: (progress: VoiceCoachProgress) => void;
  /** '좀 있다 할게요' — 코치를 멈춘 뒤 부른다 (선택) */
  onLater?: (progress: VoiceCoachProgress) => void;
  /** 동작 영상·GIF 영역 (선택) */
  renderMedia?: (item: HomeworkItem) => ReactNode;
  /** 쉬는 시간에 보여줄 버디 (선택) */
  mascot?: ReactNode;
  /** 화면 위에 띄울 시트 (선택) */
  overlay?: (controls: VoiceCoachControls) => ReactNode;
}

export function VoiceCoachSession({
  items,
  audioCtx,
  onClose,
  onFinished,
  onSetComplete,
  startAt = null,
  onProgress,
  onReportIssue,
  onLater,
  renderMedia,
  mascot,
  overlay,
}: VoiceCoachSessionProps) {
  // 실험 모드(URL 에 ?exp=1, ?voice=off, ?forceTts=1 등이 있을 때만). 일반 회원 화면은 그대로.
  const [experiment] = useState<VoiceExperimentConfig>(readExperimentFromLocation);
  const quick = Boolean(experiment.quick);
  const coachItems = useMemo(
    () =>
      items.map((item) => {
        // 템포 3티어: 1회당 초가 비어 있으면 동작 이름으로 정한다(교정·코어 5초 / 일반 근력 3초 / 빠른 반복 1.5초).
        // 음성 켬·끔은 같은 숙제를 쓰므로 템포가 같다. 저장된 값(seconds_per_rep)이 있으면 그 값이 우선이다.
        const tiered =
          item.seconds_per_rep == null ? tempoSecondsForExercise(item.name || item.exerciseName) : null;
        const normalized = normalizeCoachItem(tiered != null ? { ...item, seconds_per_rep: tiered } : item);
        // 회원 화면은 exerciseName, 숙제 원본은 name 을 쓴다.
        const named = { ...normalized, name: normalized.name || normalized.exerciseName || "운동" };
        if (!quick) return named;
        // 빠른 시연: 휴식 5초 · 반복 3회 · 버티기 5초. 세트 수와 템포는 그대로 둔다.
        return {
          ...named,
          reps: named.reps == null ? named.reps : Math.min(named.reps, QUICK_REPS),
          hold_seconds: named.hold_seconds == null ? named.hold_seconds : Math.min(named.hold_seconds, QUICK_HOLD_SECONDS),
          rest_seconds: named.rest_seconds > 0 ? QUICK_REST_SECONDS : 0,
        };
      }),
    [items, quick],
  );
  const [itemIndex, setItemIndex] = useState(0);
  const [setIndex, setSetIndex] = useState(0);
  const [side, setSide] = useState<"none" | "left" | "right">("none");
  const [phase, setPhase] = useState<CoachPhase>("work");
  const [display, setDisplay] = useState(0);
  const [paused, setPaused] = useState(false);
  const [needsResume, setNeedsResume] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  // 인앱 브라우저가 오디오를 잠근 상태. 배너의 '소리 켜기' 한 번으로 풀린다.
  const [soundLocked, setSoundLocked] = useState(!audioCtx || audioCtx.state !== "running");
  const [coachCue, setCoachCue] = useState<string | null>(null);
  const [countAudio, setCountAudio] = useState<CountAudioStatus>("idle");
  const [output, setOutput] = useState<OutputKind>(experiment.output);
  const [experimentEnd, setExperimentEnd] = useState<
    { reason: "finished" | "closed"; summary?: VoiceCoachSummary } | null
  >(null);
  const loggerRef = useRef<VoiceLogger | null>(null);
  if (experiment.enabled && loggerRef.current === null) {
    // 빠른 시연(quick=1)·원장이 고른 운동(pick=…) 기록은 실험 기록과 다른 저장소에 남긴다.
    loggerRef.current = createVoiceLogger(experiment, { storage: voiceLogStorageFor(experiment) });
  }
  const voiceOff = experiment.enabled && experiment.voice === "off";
  const forceTts = experiment.enabled && experiment.forceTts;
  const beepOff = experiment.enabled && experiment.beep === "off";
  /** 지금 블록(세트, 양쪽 동작은 한쪽)의 로그 번호 */
  const blockIndexRef = useRef<number | null>(null);

  const pausedRef = useRef(false);
  const resumeAttemptRef = useRef(0);
  const resumingRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(audioCtx);
  const timerRef = useRef<number | null>(null);
  const spokenItemRef = useRef<number>(-1);
  const itemIndexRef = useRef(0);
  const setIndexRef = useRef(0);
  const sideRef = useRef<"none" | "left" | "right">("none");
  const phaseRef = useRef<CoachPhase>("work");
  const displayRef = useRef(0);

  // 0ms 카운트: 디코딩해 둔 AudioBuffer + 재생 중인 소스(일시정지 시 정지)
  const bankRef = useRef<CountAudioBank>(new Map());
  const countSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  // 고정 안내 멘트(사전 녹음) — 카톡 인앱 브라우저에서도 실제로 들리게 한다
  const cueBankRef = useRef<CueAudioBank>(new Map());
  const cueSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  // 코칭 멘트: 현재 동작의 멘트 목록, 재생 순서, 배지 표시 타이머
  const cueListRef = useRef<string[]>([...DEFAULT_COACHING_CUES]);
  const cueCursorRef = useRef(0);
  const cueTimerRef = useRef<number | null>(null);
  const cueVoiceTimerRef = useRef<number | null>(null);
  /** 휴식 시작 뒤 "다음은 OO입니다" 를 말할 타이머 */
  const restVoiceTimerRef = useRef<number | null>(null);
  /** 휴식이 끝나면 시작할 동작·세트 (세트 사이 휴식과 동작 사이 휴식 모두) */
  const restTargetRef = useRef<{ idx: number; setNo: number; side: "none" | "left" | "right" } | null>(null);
  /** 이번 휴식 길이(+30초 연장 포함) — 10초 남음 안내를 할지 정한다 */
  const restLengthRef = useRef(0);
  /** 시작 준비(이름·멘트·셋둘하나) 뒤에 시작할 세트. null 이면 '반대쪽 준비'다. */
  const getReadyTargetRef = useRef<{ idx: number; setNo: number; side: "none" | "left" | "right" } | null>(null);
  const [prepareKind, setPrepareKind] = useState<"side" | "start">("side");
  /** 이번 세션에 나올 동작 이름·다음 동작·코칭 태그 (Melo 클립을 미리 받아 둔다) */
  const sessionCueTexts = useMemo(
    () =>
      coachItems.flatMap((entry) => [
        spokenExerciseName(entry.name),
        nextExerciseCueText(entry.name),
        ...resolveCoachingCues(entry.cue, entry.coachingCues),
      ]),
    [coachItems],
  );
  // 회원 기록용 진행 상황
  const completedSetsRef = useRef(startAt?.completedSets ?? 0);
  const completedItemsRef = useRef<string[]>([...(startAt?.completedItemIds ?? [])]);

  const item = coachItems[itemIndex];
  const totalSets = item?.target_sets ?? 3;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearCueTimers = useCallback(() => {
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
      cueTimerRef.current = null;
    }
    if (cueVoiceTimerRef.current !== null) {
      window.clearTimeout(cueVoiceTimerRef.current);
      cueVoiceTimerRef.current = null;
    }
    if (restVoiceTimerRef.current !== null) {
      window.clearTimeout(restVoiceTimerRef.current);
      restVoiceTimerRef.current = null;
    }
  }, []);

  const silenceCounts = useCallback(() => {
    stopCountAudio(countSourcesRef.current);
    // 진행 중인 고정 멘트도 같이 끊는다 (일시정지·화면 이탈).
    stopCountAudio(cueSourcesRef.current);
    stopCountMedia();
    stopCueMedia();
  }, []);

  /**
   * 고정 안내 멘트는 사전 녹음 파일로, 파일이 없는 동적 문장만 말하기 합성으로.
   * (speechSynthesis 는 카카오톡 인앱 브라우저에서 무음이 되므로 고정 문장에 쓰지 않는다)
   *
   * 재생 순서: HTML5 <audio>(미디어 채널) → AudioBuffer → 말하기 합성.
   */
  const fallbackCue = useCallback((cue: string, cancelPending: boolean, handle: VoiceRequestHandle | null = null) => {
    const ctx = ctxRef.current;
    if (ctx && ctx.state === "running") {
      const sources = playCueAudio(ctx, cueBankRef.current, cue);
      if (sources) {
        if (cancelPending) stopCountAudio(cueSourcesRef.current);
        cueSourcesRef.current.push(...sources);
        handle?.played("buffer", ctx);
        return;
      }
    }
    handle?.fallback("tts");
    if (!speakCue(cue, cancelPending, speechHooks(handle))) {
      handle?.fallback("none");
      handle?.failed("error");
    }
  }, []);

  /** 실험 로그: 지금 위치로 음성 요청 1건을 연다(실험 모드가 아니면 null). */
  const openVoiceRequest = useCallback(
    (type: "count" | "cue", extra: { countIndex?: number; isLast?: boolean; text?: string }) => {
      const logger = loggerRef.current;
      if (!logger) return null;
      try {
        return logger.request({
          type,
          itemIndex: itemIndexRef.current,
          setIndex: blockIndexRef.current,
          itemSet: setIndexRef.current,
          side: sideRef.current,
          countIndex: extra.countIndex ?? null,
          isLast: extra.isLast,
          text: extra.text ?? null,
          source: forceTts ? "tts" : "media",
          ctx: ctxRef.current,
        });
      } catch {
        return null;
      }
    },
    [forceTts],
  );

  const say = useCallback((text: string, cancelPending = true) => {
    const cue = text.trim();
    if (!cue) return;
    // 실험: 음성 끄기 모드는 안내 음성을 내지 않는다(화면 문구는 그대로).
    if (voiceOff) return;
    // 실험(녹음 파일 조건): 녹음이 없는 문장은 아이폰 기본 목소리로 바꿔 말하지 않고 화면에만 둔다.
    // (다른 목소리가 섞이고, 아이폰 말하기가 시간 초과로 끊기던 문제)
    if (experiment.enabled && !forceTts && !cueClipKey(cue)) return;
    const handle = openVoiceRequest("cue", { text: cue });
    // 실험: 강제 TTS — 사전 녹음 대신 말하기 합성으로만 낸다.
    if (forceTts) {
      if (!speakCue(cue, cancelPending, speechHooks(handle))) {
        handle?.fallback("none");
        handle?.failed("error");
      }
      return;
    }
    // 1순위: HTML5 <audio> — 아이폰 무음 스위치에서도 들린다.
    // 재생이 거부되면 AudioBuffer → 말하기 순으로 폴백한다.
    if (
      playCueClip(cue, {
        cancel: cancelPending,
        onRejected: () => {
          handle?.fallback("buffer");
          fallbackCue(cue, cancelPending, handle);
        },
        onPlaying: handle ? () => handle.played("media", ctxRef.current) : undefined,
      })
    ) {
      return;
    }
    handle?.fallback("buffer");
    fallbackCue(cue, cancelPending, handle);
  }, [experiment.enabled, fallbackCue, forceTts, openVoiceRequest, voiceOff]);

  /** AudioBuffer → 말하기 폴백 (미디어 채널 재생이 거부됐을 때) */
  const fallbackCount = useCallback((rep: number, handle: VoiceRequestHandle | null = null) => {
    const ctx = ctxRef.current;
    if (ctx && ctx.state === "running") {
      const sources = playCountAudio(ctx, bankRef.current, rep);
      if (sources) {
        countSourcesRef.current.push(...sources);
        handle?.played("buffer", ctx);
        return;
      }
    }
    handle?.fallback("tts");
    if (!speakRepCount(rep, false, speechHooks(handle))) {
      handle?.fallback("none");
      handle?.failed("error");
    }
  }, []);

  /** 카운트: 미디어 채널 → 준비된 버퍼 → 말하기 합성 순서로 재생. */
  const countRep = useCallback((rep: number, isLast = false) => {
    // 실험: 음성 끄기 모드는 구령을 내지 않는다(숫자·타이머 화면은 그대로).
    if (voiceOff) return;
    const handle = openVoiceRequest("count", { countIndex: rep, isLast });
    // 실험: 강제 TTS
    if (forceTts) {
      if (!speakRepCount(rep, false, speechHooks(handle))) {
        handle?.fallback("none");
        handle?.failed("error");
      }
      return;
    }
    // 1순위: HTML5 <audio> (미디어 채널)
    if (
      playCountClips(rep, {
        onRejected: () => {
          handle?.fallback("buffer");
          fallbackCount(rep, handle);
        },
        onPlaying: handle ? () => handle.played("media", ctxRef.current) : undefined,
      })
    ) {
      return;
    }
    handle?.fallback("buffer");
    fallbackCount(rep, handle);
  }, [fallbackCount, forceTts, openVoiceRequest, voiceOff]);

  /** 화면 중앙 코칭 배지 + (카운트와 겹치지 않게) 음성 큐. */
  const showCoachingCue = useCallback((text: string | undefined, voiceDelayMs: number | null = COACHING_VOICE_DELAY_MS) => {
    const cue = (text ?? "").trim();
    if (!cue) return;
    setCoachCue(cue);
    if (cueTimerRef.current !== null) window.clearTimeout(cueTimerRef.current);
    cueTimerRef.current = window.setTimeout(() => {
      cueTimerRef.current = null;
      setCoachCue(null);
    }, COACHING_BADGE_MS);
    if (cueVoiceTimerRef.current !== null) window.clearTimeout(cueVoiceTimerRef.current);
    cueVoiceTimerRef.current = null;
    if (voiceDelayMs === null) return;
    cueVoiceTimerRef.current = window.setTimeout(() => {
      cueVoiceTimerRef.current = null;
      if (pausedRef.current) return;
      say(cue, false);
    }, voiceDelayMs);
  }, [say]);

  const nextCoachingCue = useCallback(() => {
    const list = cueListRef.current;
    if (list.length === 0) return undefined;
    const cue = list[cueCursorRef.current % list.length];
    cueCursorRef.current += 1;
    return cue;
  }, []);

  const pauseSession = useCallback(() => {
    if (!pausedRef.current) loggerRef.current?.pause();
    loggerRef.current?.cancelPending();
    pausedRef.current = true;
    resumeAttemptRef.current += 1;
    resumingRef.current = false;
    clearTimer();
    clearCueTimers();
    silenceCounts();
    cancelSpeech();
    setCoachCue(null);
    setPaused(true);
    setResuming(false);
  }, [clearCueTimers, clearTimer, silenceCounts]);

  const resumeSession = async () => {
    if (resumingRef.current) return;
    resumingRef.current = true;
    setResuming(true);
    const attempt = ++resumeAttemptRef.current;
    // '이어서' 탭도 제스처다 — 미디어 채널을 같은 자리에서 다시 연다.
    const mediaReady = primeMediaChannels();
    const audioReady = await resumeAudioFromGesture(ctxRef.current);
    // A hide, close, or finish during the await invalidates this continuation.
    if (attempt !== resumeAttemptRef.current) return;
    if (document.visibilityState === "hidden") {
      pauseSession();
      setNeedsResume(true);
      return;
    }
    resumingRef.current = false;
    pausedRef.current = false;
    loggerRef.current?.resume();
    // 미디어 채널이 열렸으면 Web Audio 가 잠겨 있어도 카운트·멘트는 들린다.
    setAudioUnavailable(!audioReady && !mediaReady);
    setSoundLocked(!audioReady && !mediaReady);
    setResuming(false);
    setNeedsResume(false);
    setPaused(false);
  };

  /**
   * '소리 켜기' — 탭 한 번으로 AudioContext 잠금을 풀고, 카운트·멘트 클립을 다시 받는다.
   * 카카오톡 인앱 브라우저처럼 제스처 없이는 소리가 안 나는 곳을 위한 복구 버튼.
   */
  const retrySound = useCallback(async () => {
    // 이 탭은 사용자 제스처다 — 미디어 채널을 먼저 연다.
    const mediaReady = primeMediaChannels();
    let ctx = ctxRef.current;
    if (!ctx || ctx.state === "closed") {
      ctx = await unlockAudioFromGesture();
    }
    if (!ctx) {
      setSoundLocked(true);
      setAudioUnavailable(true);
      return;
    }
    ctxRef.current = ctx;
    const ready = await resumeAudioFromGesture(ctx);
    setSoundLocked(!ready && !mediaReady);
    setAudioUnavailable(!ready && !mediaReady);
    if (!ready && !mediaReady) return;
    if (bankRef.current.size === 0) {
      setCountAudio("loading");
      const bank = await loadCountAudio(ctx);
      bankRef.current = bank;
      setCountAudio(bank.size > 0 || hasMediaChannels() ? "ready" : "unavailable");
    }
    if (cueBankRef.current.size === 0) {
      cueBankRef.current = await loadCueAudio(ctx, { texts: sessionCueTexts });
    }
    // 잠금을 풀었으니 지금 들려줘야 '켜졌다'는 걸 알 수 있다.
    if (!playCountClips(1, { onRejected: () => speakRepCount(1) })) {
      if (!playCountAudio(ctx, bankRef.current, 1)) speakRepCount(1);
    }
  }, [sessionCueTexts]);

  const beep = useCallback((kind: BeepKind) => {
    if (beepOff) return;
    const ctx = ctxRef.current;
    if (!ctx || ctx.state !== "running") return;
    try {
      playBeep(ctx, kind);
    } catch {
      // visual fallback only
    }
  }, [beepOff]);

  const clearRestVoice = useCallback(() => {
    restTargetRef.current = null;
    if (restVoiceTimerRef.current !== null) {
      window.clearTimeout(restVoiceTimerRef.current);
      restVoiceTimerRef.current = null;
    }
  }, []);

  const stageWork = useCallback(
    (idx: number, setNo: number, nextSide: "none" | "left" | "right") => {
      const current = coachItems[idx];
      if (!current) return;
      clearRestVoice();
      getReadyTargetRef.current = null;
      itemIndexRef.current = idx;
      setIndexRef.current = setNo;
      sideRef.current = nextSide;
      phaseRef.current = "ready";
      displayRef.current = 0;
      setItemIndex(idx);
      setSetIndex(setNo);
      setSide(nextSide);
      setPhase("ready");
      setDisplay(0);
      setCoachCue(null);
      loggerRef.current?.readyShown();
    },
    [clearRestVoice, coachItems]
  );

  const startWork = useCallback(
    (idx: number, setNo: number, nextSide: "none" | "left" | "right") => {
      const current = coachItems[idx];
      if (!current) return;
      clearRestVoice();
      getReadyTargetRef.current = null;
      itemIndexRef.current = idx;
      setIndexRef.current = setNo;
      sideRef.current = nextSide;
      phaseRef.current = "work";
      if (loggerRef.current) {
        blockIndexRef.current = loggerRef.current.setStarted({
          itemIndex: idx,
          itemSet: setNo,
          side: nextSide,
          effortKind: current.effort_kind === "hold" ? "hold" : "reps",
          plannedReps: current.effort_kind === "hold" ? current.hold_seconds ?? 30 : current.reps ?? 10,
        });
      }
      setItemIndex(idx);
      setSetIndex(setNo);
      setSide(nextSide);
      setPhase("work");

      const isNewItem = spokenItemRef.current !== idx;
      if (isNewItem) {
        cueListRef.current = resolveCoachingCues(current.cue, current.coachingCues);
        cueCursorRef.current = 0;
      }
      const firstCue = cueListRef.current[0];
      if (isNewItem && !pausedRef.current) {
        spokenItemRef.current = idx;
        // 동작 이름만 먼저 말하고(영문 괄호 뗌), 첫 코칭 멘트는 아래 배지와 함께 1.4초 뒤에 말한다.
        // (예전에는 이름+멘트를 한 문장으로 말한 뒤 멘트를 또 말해 겹치고 끊겼다)
        say(spokenExerciseName(current.name));
        if (firstCue) showCoachingCue(firstCue, 1400);
      }
      if (!pausedRef.current) {
        // '세트 시작' 탭(사용자 제스처) 안에서 미디어 채널을 연다.
        if (primeMediaChannels()) setSoundLocked(false);
        beep("start");
        // 체키 '호루라기' — 세트/동작이 시작될 때마다 다시 튼다.
        // (호루라기 장면은 유한 반복 뒤 대표 자세에서 멈추므로, 새 세트가 시작되면 처음부터 다시)
        useChekiStore.getState().emit({ type: "workoutStart" });
      }
      if (current.effort_kind === "hold") {
        const secs = current.hold_seconds ?? 30;
        displayRef.current = secs;
        setDisplay(secs);
      } else {
        displayRef.current = 1;
        setDisplay(1);
        // 동작 소개는 시작 준비에서 끝났으므로 첫 세트도 "하나"부터 센다.
        // (소개 없이 바로 시작된 경우만 겹치지 않게 쉰다)
        if (!pausedRef.current && !isNewItem) countRep(1, (current.reps ?? 10) <= 1);
      }
    },
    [beep, clearRestVoice, coachItems, countRep, say, showCoachingCue]
  );

  /**
   * 세트 시작 전 준비(7초, 빠른 시연 5초): 동작 이름 → 첫 코칭 멘트 → 셋·둘·하나 → 시작("하나").
   * '세트 시작' 버튼과 동작이 바뀌는 휴식 끝에서 쓴다. 음성 끄기도 같은 시간 흐름이다(소리만 없다).
   */
  const beginGetReady = useCallback(
    (idx: number, setNo: number, nextSide: "none" | "left" | "right") => {
      const current = coachItems[idx];
      if (!current) return;
      clearRestVoice();
      const secs = quick ? QUICK_GET_READY_SECONDS : GET_READY_SECONDS;
      getReadyTargetRef.current = { idx, setNo, side: nextSide };
      itemIndexRef.current = idx;
      setIndexRef.current = setNo;
      sideRef.current = nextSide;
      phaseRef.current = "prepare";
      displayRef.current = secs;
      setItemIndex(idx);
      setSetIndex(setNo);
      setSide(nextSide);
      setPrepareKind("start");
      setPhase("prepare");
      setDisplay(secs);
      setCoachCue(null);
      // 버튼을 누른 경우 그 탭 안에서 미디어 채널을 연다.
      if (primeMediaChannels()) setSoundLocked(false);
      if (spokenItemRef.current === idx || pausedRef.current) return;
      spokenItemRef.current = idx;
      cueListRef.current = resolveCoachingCues(current.cue, current.coachingCues);
      cueCursorRef.current = 0;
      say(spokenExerciseName(current.name));
      const firstCue = cueListRef.current[0];
      if (firstCue && !quick) {
        cueCursorRef.current = 1;
        showCoachingCue(firstCue, 1800);
      }
    },
    [clearRestVoice, coachItems, quick, say, showCoachingCue]
  );

  const plannedSets = useMemo(
    () => coachItems.reduce((sum, entry) => sum + (entry.target_sets || 3), 0),
    [coachItems],
  );

  /** 실험 로그: 지금 블록이 타이머 끝 전에 끝났을 때(버튼·닫기) */
  const endOpenBlock = useCallback((endMode: string) => {
    const logger = loggerRef.current;
    if (!logger || phaseRef.current !== "work") return;
    const current = coachItems[itemIndexRef.current];
    const atRep =
      current?.effort_kind === "hold"
        ? Math.max(0, (current.hold_seconds ?? 30) - displayRef.current)
        : displayRef.current;
    logger.setEnded(endMode, false, atRep);
  }, [coachItems]);

  const finishAll = useCallback((reason: string = "finish_button") => {
    endOpenBlock(reason);
    pauseSession();
    beep("done");
    const summary = {
      itemIds: [...completedItemsRef.current],
      sets: completedSetsRef.current,
    };
    const logger = loggerRef.current;
    if (logger) {
      logger.sessionEnded("finished", completedSetsRef.current, plannedSets);
      // 실험 모드: 기록에 넘기기 전에 3문항 설문과 CSV 화면을 먼저 보여준다.
      setExperimentEnd({ reason: "finished", summary });
      return;
    }
    onFinished(summary);
  }, [beep, endOpenBlock, onFinished, pauseSession, plannedSets]);

  const advanceAfterWork = useCallback(() => {
    const idx = itemIndexRef.current;
    const current = coachItems[idx];
    // 실험 로그: 세트(블록) 끝은 회원이 누르지 않고 앱 타이머가 정한다.
    loggerRef.current?.setEnded("auto_timer", true, null);
    if (!current) {
      finishAll("auto_timer");
      return;
    }
    const setNo = setIndexRef.current;
    const perSide = Boolean(current.per_side);
    const currentSide = sideRef.current;

    if (perSide && currentSide === "left") {
      phaseRef.current = "prepare";
      sideRef.current = "right";
      displayRef.current = SIDE_PREPARATION_SECONDS;
      setPrepareKind("side");
      setPhase("prepare");
      setSide("right");
      setDisplay(SIDE_PREPARATION_SECONDS);
      say("반대쪽(오른쪽) 준비하세요");
      return;
    }

    // 이번 세트는 끝났다 → 회원 기록으로 넘긴다.
    const setsForItem = current.target_sets || 3;
    completedSetsRef.current += 1;
    onSetComplete?.(current, setNo + 1, setsForItem);
    if (setNo + 1 >= setsForItem && !completedItemsRef.current.includes(current.id)) {
      completedItemsRef.current.push(current.id);
    }

    /**
     * 휴식: "휴식 N초입니다" → 2초 뒤 "다음은 OO입니다" → (20초 이상이면) "10초 남았습니다" → 3·2·1 → 자동 시작.
     * 동작이 바뀔 때도 같은 휴식을 거쳐 다음 동작으로 넘어간다(예전에는 준비 화면에서 눌러야 했다).
     * 음성 끄기 모드는 say() 가 말하지 않으므로 화면·타이머 흐름만 같다.
     */
    const enterRest = (rest: number, target: { idx: number; setNo: number; side: "none" | "left" | "right" }) => {
      phaseRef.current = "rest";
      setPhase("rest");
      displayRef.current = rest;
      setDisplay(rest);
      restLengthRef.current = rest;
      restTargetRef.current = target;
      beep("rest");
      const nextName = coachItems[target.idx]?.name;
      // "다음은 OO입니다" 녹음이 있으면 그대로, 없으면 "다음 동작입니다" → (녹음이 있으면) 이름.
      const nextLines: string[] = [];
      if (nextName) {
        const full = nextExerciseCueText(nextName);
        if (cueClipKey(full) || forceTts || !experiment.enabled) nextLines.push(full);
        else {
          nextLines.push(NEXT_GENERIC_CUE_TEXT);
          if (cueClipKey(spokenExerciseName(nextName))) nextLines.push(spokenExerciseName(nextName));
        }
      }
      const lines: Array<[string, number]> = [];
      if (rest >= 8 || nextLines.length === 0) {
        lines.push([`휴식 ${rest}초입니다.`, REST_VOICE_LEAD_MS]);
        nextLines.forEach((line, i) => lines.push([line, i === 0 ? REST_NEXT_VOICE_DELAY_MS : REST_NAME_AFTER_GENERIC_MS]));
      } else {
        // 짧은 휴식(빠른 시연 5초)은 3·2·1 과 겹치지 않게 다음 동작만 말한다.
        nextLines.forEach((line, i) => lines.push([line, i === 0 ? REST_VOICE_LEAD_MS : REST_NAME_AFTER_GENERIC_MS]));
      }
      // 차례로 말한다(한 채널이라 겹치면 앞 문장이 끊긴다).
      const speakNext = (at: number) => {
        const entry = lines[at];
        if (!entry) return;
        if (restVoiceTimerRef.current !== null) window.clearTimeout(restVoiceTimerRef.current);
        restVoiceTimerRef.current = window.setTimeout(() => {
          restVoiceTimerRef.current = null;
          if (pausedRef.current || phaseRef.current !== "rest") return;
          say(entry[0]);
          speakNext(at + 1);
        }, entry[1]);
      };
      speakNext(0);
    };

    const lastSet = setNo >= setsForItem - 1;
    if (!lastSet) {
      const rest = current.rest_seconds ?? 20;
      if (rest === 0) {
        stageWork(idx, setNo + 1, current.per_side ? "left" : "none");
        return;
      }
      enterRest(rest, { idx, setNo: setNo + 1, side: current.per_side ? "left" : "none" });
      return;
    }

    if (idx < coachItems.length - 1) {
      const nextItem = coachItems[idx + 1];
      const nextSide = nextItem.per_side ? "left" : "none";
      const rest = current.rest_seconds ?? 20;
      if (rest === 0) {
        stageWork(idx + 1, 0, nextSide);
        return;
      }
      enterRest(rest, { idx: idx + 1, setNo: 0, side: nextSide });
      return;
    }
    finishAll("auto_timer");
  }, [beep, coachItems, experiment.enabled, finishAll, forceTts, onSetComplete, say, stageWork]);

  const tick = useCallback(() => {
    if (pausedRef.current) return;
    const current = coachItems[itemIndexRef.current];
    if (!current) return;

    if (phaseRef.current !== "work") {
      const preparingSide = phaseRef.current === "prepare";
      const next = displayRef.current - 1;
      if (next <= 0) {
        // 핸즈프리: 쉬는 시간 끝의 '3, 2, 1' 뒤에 다음 세트(또는 다음 동작)를 바로 시작한다.
        // 반대쪽 준비도 같은 방식이다. '바로 할게요'는 그대로 준비 화면으로 넘어간다.
        const getReady = preparingSide ? getReadyTargetRef.current : null;
        if (getReady) {
          startWork(getReady.idx, getReady.setNo, getReady.side);
          return;
        }
        const target = !preparingSide ? restTargetRef.current : null;
        if (target) {
          // 다른 동작으로 넘어가면 시작 준비(이름·멘트·셋둘하나)를 한 번 더 거친다.
          if (target.idx !== itemIndexRef.current) beginGetReady(target.idx, target.setNo, target.side);
          else startWork(target.idx, target.setNo, target.side);
          return;
        }
        const nextSet = setIndexRef.current + (preparingSide ? 0 : 1);
        const nextSide = preparingSide ? "right" : current.per_side ? "left" : "none";
        startWork(itemIndexRef.current, nextSet, nextSide);
        return;
      }
      displayRef.current = next;
      setDisplay(next);
      if (!preparingSide && next === 10 && restLengthRef.current >= 20) say(remainingCueText(10));
      if (next <= 3) {
        beep("tick");
        // 반대쪽 준비는 안내 문장이 끝나게 둔다. 다음 동작으로 넘어가는 휴식은 시작 준비에서 셋·둘·하나를 센다.
        const startPrep = preparingSide && getReadyTargetRef.current !== null;
        const restToNewItem =
          !preparingSide && restTargetRef.current !== null && restTargetRef.current.idx !== itemIndexRef.current;
        if (startPrep || (!preparingSide && !restToNewItem)) say(String(next));
      }
      return;
    }

    if (current.effort_kind === "hold") {
      // 버티기: 매초 지난 초를 센다(하나, 둘, … 스물). 코칭 멘트는 숫자와 겹치지 않게 화면에만.
      const holdSecs = current.hold_seconds ?? 30;
      const next = displayRef.current - 1;
      beep("tick");
      const elapsed = holdSecs - next;
      if (elapsed >= 1) countRep(elapsed, next <= 0);
      if (next === Math.floor(holdSecs / 2)) {
        const cue = nextCoachingCue();
        if (cue) showCoachingCue(cue, null);
      }
      if (next <= 0) {
        advanceAfterWork();
        return;
      }
      displayRef.current = next;
      setDisplay(next);
      return;
    }

    const reps = current.reps ?? 10;
    const nextRep = displayRef.current + 1;
    beep("tick");
    if (nextRep > reps) {
      advanceAfterWork();
      return;
    }
    displayRef.current = nextRep;
    setDisplay(nextRep);
    countRep(nextRep, nextRep === reps);
    if (isCoachingBeat(nextRep, reps)) {
      const cue = nextCoachingCue();
      const tempo = current.seconds_per_rep || 3;
      if (cue) showCoachingCue(cue, tempo >= REP_COACHING_VOICE_MIN_TEMPO_SECONDS ? REP_COACHING_VOICE_DELAY_MS : null);
    }
  }, [advanceAfterWork, beep, beginGetReady, coachItems, countRep, nextCoachingCue, say, showCoachingCue, startWork]);

  useEffect(() => {
    ctxRef.current = audioCtx;
    setSoundLocked(!audioCtx || audioCtx.state !== "running");
  }, [audioCtx]);

  // 입장 전 '소리 확인'에서 미디어 채널을 이미 열었다면 배너 없이 시작한다.
  useEffect(() => {
    if (!hasMediaChannels()) return;
    setSoundLocked(false);
    setAudioUnavailable(false);
    setCountAudio((prev) => (prev === "unavailable" ? "ready" : prev));
  }, []);

  // 카운트 클립은 한 번만 받아 두고, 이후 카운트는 메모리에서 바로 재생한다.
  useEffect(() => {
    let cancelled = false;
    const ctx = audioCtx;
    if (!ctx) {
      countSourcesRef.current = [];
      return;
    }
    setCountAudio("loading");
    void loadCountAudio(ctx).then((bank) => {
      if (cancelled) return;
      bankRef.current = bank;
      setCountAudio(bank.size > 0 || hasMediaChannels() ? "ready" : "unavailable");
    });
    return () => {
      cancelled = true;
    };
  }, [audioCtx]);

  // 고정 안내 멘트도 한 번만 받아 둔다. 실패해도 동적 멘트 폴백만 쓰면 된다.
  useEffect(() => {
    let cancelled = false;
    const ctx = audioCtx;
    if (!ctx) return;
    void loadCueAudio(ctx, { texts: sessionCueTexts }).then((bank) => {
      if (!cancelled) cueBankRef.current = bank;
    });
    return () => {
      cancelled = true;
    };
  }, [audioCtx, sessionCueTexts]);

  useEffect(() => {
    if (!coachItems.length) return;
    const startIndex = Math.min(Math.max(0, startAt?.itemIndex ?? 0), coachItems.length - 1);
    const startSet = Math.max(0, startAt?.setIndex ?? 0);
    stageWork(startIndex, startSet, coachItems[startIndex].per_side ? "left" : "none");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 진행 위치를 바깥(기기 저장)에 알린다. 세트·동작이 바뀔 때만.
  useEffect(() => {
    onProgress?.({
      itemIndex,
      setIndex,
      completedItemIds: [...completedItemsRef.current],
      completedSets: completedSetsRef.current,
    });
  }, [itemIndex, setIndex, phase, onProgress]);

  useEffect(() => {
    clearTimer();
    if (paused || needsResume || resuming || phase === "ready" || !item) return;
    const current = coachItems[itemIndex];
    const delay =
      phase !== "work"
        ? 1000
        : current.effort_kind === "hold"
          ? 1000
          : Math.max(500, (current.seconds_per_rep || 3) * 1000);
    timerRef.current = window.setTimeout(tick, delay);
    return clearTimer;
  }, [paused, needsResume, resuming, item, itemIndex, setIndex, side, phase, display, tick, coachItems, clearTimer]);

  useEffect(() => {
    const onHide = (event: Event) => {
      if (event.type === "pagehide" || document.visibilityState === "hidden") {
        pauseSession();
        setNeedsResume(true);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      resumeAttemptRef.current += 1;
      resumingRef.current = false;
      clearTimer();
      clearCueTimers();
      silenceCounts();
      cancelSpeech();
    };
  }, [clearCueTimers, clearTimer, pauseSession, silenceCounts]);

  if (experimentEnd) {
    return (
      <VoiceExperimentPanel
        sessionId={loggerRef.current?.sessionId ?? null}
        condition={loggerRef.current?.config ?? experiment}
        reason={experimentEnd.reason}
        onSurvey={(answers) => loggerRef.current?.survey(answers)}
        onContinue={() => {
          const ended = experimentEnd;
          setExperimentEnd(null);
          if (ended.reason === "finished") onFinished(ended.summary);
          else onClose();
        }}
      />
    );
  }

  if (!item) return null;

  const workLabel =
    item.effort_kind === "hold"
      ? `${display}`
      : `${display} / ${item.reps ?? 10}`;
  const workUnit = item.effort_kind === "hold" ? "초" : "회";
  const sideLabel = side === "left" ? "왼쪽" : side === "right" ? "오른쪽" : null;

  const goPrev = () => {
    if (itemIndex <= 0 && setIndex <= 0) return;
    endOpenBlock("prev_button");
    if (setIndex > 0) {
      stageWork(itemIndex, setIndex - 1, item.per_side ? "left" : "none");
      return;
    }
    const prev = coachItems[itemIndex - 1];
    stageWork(itemIndex - 1, 0, prev.per_side ? "left" : "none");
  };

  const goNext = () => {
    if (itemIndex >= coachItems.length - 1 && setIndex >= totalSets - 1) {
      finishAll("next_button");
      return;
    }
    endOpenBlock("next_button");
    if (setIndex < totalSets - 1) {
      stageWork(itemIndex, setIndex + 1, item.per_side ? "left" : "none");
      return;
    }
    const next = coachItems[itemIndex + 1];
    if (next) stageWork(itemIndex + 1, 0, next.per_side ? "left" : "none");
  };

  const snapshot = (): VoiceCoachProgress => ({
    itemIndex: itemIndexRef.current,
    setIndex: setIndexRef.current,
    completedItemIds: [...completedItemsRef.current],
    completedSets: completedSetsRef.current,
  });

  /** 쉬는 시간 +30초 (타이머만 늘린다) */
  const extendRest = () => {
    if (phaseRef.current !== "rest") return;
    displayRef.current += 30;
    restLengthRef.current += 30;
    setDisplay(displayRef.current);
  };

  const controls: VoiceCoachControls = {
    pause: () => pauseSession(),
    resume: () => {
      if (pausedRef.current) void resumeSession();
    },
    skipToNextItem: () => {
      const nextIdx = itemIndexRef.current + 1;
      const next = coachItems[nextIdx];
      if (!next) {
        finishAll("skip_item");
        return;
      }
      endOpenBlock("skip_item");
      stageWork(nextIdx, 0, next.per_side ? "left" : "none");
      if (pausedRef.current) void resumeSession();
    },
    finish: () => finishAll("finish_sheet"),
  };

  const nextItem = coachItems[itemIndex + 1];
  const restNextLabel =
    setIndex + 1 < totalSets
      ? `다음 · ${item.name} ${setIndex + 2}세트 ${item.effort_kind === "hold" ? `${item.hold_seconds ?? 30}초` : `${item.reps ?? 10}회`}`
      : nextItem
        ? `다음 · ${nextItem.name}`
        : "다음 · 마무리";
  const phaseWord =
    phase === "work" ? (item.effort_kind === "hold" ? "버티기" : null) : null;
  const repMs = Math.max(500, (item.seconds_per_rep || 3) * 1000);
  const pausedNow = paused || needsResume;
  const itemProgress = coachItems.map((entry, index) =>
    index < itemIndex ? 1 : index > itemIndex ? 0 : Math.min(1, setIndex / Math.max(1, entry.target_sets || 3))
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white text-[#111111]">
      <header className="px-5 pt-[max(env(safe-area-inset-top),14px)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[24px] font-bold tracking-tight">
              {phase === "rest" ? "쉬는 시간" : item.name}
            </h1>
            <div className="mt-0.5 text-[15px] font-medium tabular-nums text-[#4B5563]">
              동작 {itemIndex + 1} / {coachItems.length} · 세트 {setIndex + 1} / {totalSets}
              {sideLabel ? ` · ${sideLabel}` : ""}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="rounded-full bg-[#F5F6F8] px-3 py-1.5 text-xs font-semibold text-[#374151]"
              role="status"
            >
              {countAudio === "ready"
                ? "카운트 준비됨"
                : countAudio === "loading"
                  ? "카운트 준비 중…"
                  : countAudio === "unavailable"
                    ? "기본 음성 사용"
                    : "카운트 확인 중"}
            </span>
            <button
              type="button"
              onClick={() => {
                endOpenBlock("close");
                pauseSession();
                if (loggerRef.current) {
                  // 실험 모드: 닫아도 CSV 를 뽑을 수 있게 종료 화면을 보여준다.
                  loggerRef.current.sessionEnded("closed", completedSetsRef.current, plannedSets);
                  setExperimentEnd({ reason: "closed" });
                  return;
                }
                onClose();
              }}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#4B5563] transition-transform active:scale-[0.98]"
            >
              닫기
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {itemProgress.map((value, index) => (
            <span key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-[#E8EAED]">
              <span
                className="block h-full origin-left rounded-full bg-[#111111] transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${value})` }}
              />
            </span>
          ))}
        </div>
        {soundLocked || audioUnavailable ? (
          <div
            role="status"
            data-testid="sound-unlock-banner"
            className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#EEF3FF] px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-snug text-[#1E40AF]">
                카톡 안에서는 소리가 잠겨 있을 수 있어요.
              </p>
              {audioUnavailable ? (
                <p className="mt-0.5 text-[12px] leading-snug text-[#1E40AF]/80">
                  소리를 다시 켜지 못했어요. 화면 타이머를 보며 계속 진행하세요.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void retrySound()}
              className="min-h-9 shrink-0 rounded-full bg-[#2563EB] px-3 text-[13px] font-bold text-white transition-transform active:scale-[0.98]"
            >
              소리 켜기
            </button>
          </div>
        ) : null}
        {experiment.enabled ? (
          <div className="mt-2 rounded-xl border border-dashed border-[#C9CDD2] px-3 py-2" data-testid="voice-experiment-bar">
            <div className="text-[12px] font-semibold text-[#374151]">
              시험 모드 · 음성 {voiceOff ? "끔" : "켬"}
              {voiceOff ? "" : forceTts ? " · 합성 음성" : " · 녹음 음성"}
              {beepOff ? " · 삑 소리 끔" : ""}
              {quick ? " · 빠른 시연" : ""}
              {experiment.pick ? " · 원장이 고른 운동" : ""}
            </div>
            {phase === "ready" ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="소리 나오는 곳">
                {OUTPUT_CHOICES.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={output === choice.value}
                    onClick={() => {
                      setOutput(choice.value);
                      loggerRef.current?.setOutput(choice.value);
                    }}
                    className={
                      output === choice.value
                        ? "min-h-8 rounded-full bg-[#111111] px-3 text-[12px] font-semibold text-white"
                        : "min-h-8 rounded-full bg-[#F5F6F8] px-3 text-[12px] font-semibold text-[#374151]"
                    }
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      <main className="relative flex flex-1 flex-col overflow-y-auto px-5 pb-3 pt-4">
        {phase !== "rest" && renderMedia ? (
          <div className="relative">
            {renderMedia(item)}
            {coachCue ? (
              <span
                role="status"
                data-testid="coach-cue-badge"
                className="absolute inset-x-3 bottom-3 rounded-2xl bg-[#111111]/80 px-4 py-2.5 text-[17px] font-bold leading-snug text-white transition-opacity duration-200"
              >
                <span className="block text-[11px] font-medium text-white/80">원장님</span>
                “{coachCue}”
              </span>
            ) : null}
          </div>
        ) : null}

        {phase !== "rest" && !renderMedia && coachCue ? (
          <span
            role="status"
            data-testid="coach-cue-badge"
            className="rounded-2xl bg-[#F5F6F8] px-4 py-3 text-[17px] font-bold leading-snug transition-opacity duration-200"
          >
            “{coachCue}”
          </span>
        ) : null}

        {phase !== "rest" && !renderMedia && item.cue ? (
          <p className="mt-3 text-base font-medium leading-relaxed text-[#374151]">{item.cue}</p>
        ) : null}

        <div className={phase === "rest" ? "mt-2 text-center" : "mt-6 flex items-end justify-between gap-3"}>
          <div className={phase === "rest" ? "" : "min-w-0"}>
            <div className="mb-1 text-sm font-semibold text-[#4B5563]">
              {phase === "prepare" ? (prepareKind === "start" ? "시작 준비 · 초" : "오른쪽 준비 · 초") : phase === "rest" ? "쉬는 시간" : phase === "ready" ? "준비되면 시작해요" : item.effort_kind === "hold" ? `남은 시간 · ${workUnit}` : "지금 횟수"}
            </div>
            <div className="flex items-baseline justify-center gap-1">
              <div className="text-7xl font-bold leading-none tracking-tight tabular-nums sm:text-8xl">
                {phase === "ready" ? (
                  "준비"
                ) : phase !== "work" ? (
                  display
                ) : item.effort_kind === "hold" ? (
                  workLabel
                ) : (
                  <>
                    {display}
                    <span className="text-4xl font-semibold text-[#4B5563]"> / {item.reps ?? 10}</span>
                  </>
                )}
              </div>
              {phase === "rest" || phase === "prepare" ? (
                <span className="text-2xl font-bold text-[#4B5563]">초</span>
              ) : phase === "work" && item.effort_kind !== "hold" ? (
                <span className="text-xl font-semibold text-[#4B5563]">회</span>
              ) : null}
            </div>
            {phase === "rest" ? (
              <div className="mt-3 text-base font-semibold text-[#374151]">{restNextLabel}</div>
            ) : null}
            {phase === "prepare" ? (
              <div className="mt-3 text-base font-semibold text-[#374151]">
                {prepareKind === "start" ? "자세를 잡고 준비하세요" : "반대쪽(오른쪽) 준비하세요"}
              </div>
            ) : null}
          </div>

          {phase === "work" ? (
            <div className="relative h-12 min-w-[96px] text-right text-[34px] font-bold leading-none" aria-hidden>
              {phaseWord ? (
                <span>{phaseWord}</span>
              ) : (
                <>
                  <span
                    key={`up-${display}`}
                    className="ds-rep-up absolute right-0 top-0"
                    style={{ animationDuration: `${repMs}ms` }}
                  >
                    올리고
                  </span>
                  <span
                    key={`down-${display}`}
                    className="ds-rep-down absolute right-0 top-0"
                    style={{ animationDuration: `${repMs}ms` }}
                  >
                    내리고
                  </span>
                </>
              )}
            </div>
          ) : null}
        </div>

        {phase === "rest" ? (
          <div className="mt-6 flex flex-col items-center gap-3">
            {mascot}
            {item.cue || coachCue ? (
              <div className="w-full rounded-[20px] bg-[#F5F6F8] px-5 py-4 text-center">
                <p className="text-xs font-semibold text-[#4B5563]">원장님</p>
                <p className="mt-1 text-[19px] font-bold leading-snug">“{coachCue ?? item.cue}”</p>
                <p className="mt-1.5 text-sm text-[#4B5563]">숨 고르세요. 3, 2, 1 뒤에 다음 세트가 저절로 시작돼요.</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {needsResume ? (
          <p className="mt-4 rounded-xl bg-[#F5F6F8] px-3 py-2 text-sm font-semibold text-[#374151]">
            화면이 꺼졌거나 앱이 백그라운드로 갔습니다. 이어서를 누르세요.
          </p>
        ) : null}
      </main>

      <footer className="space-y-2 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-2">
        {phase === "ready" ? (
          <button
            type="button"
            onClick={() => beginGetReady(itemIndex, setIndex, side)}
            className="min-h-16 w-full rounded-2xl bg-[#2563EB] px-5 text-lg font-bold text-white transition-transform active:scale-[0.98]"
          >
            {itemIndex > 0 && setIndex === 0 ? "다음 동작 시작" : `${setIndex + 1}세트 시작`}
          </button>
        ) : phase === "rest" ? (
          <button
            type="button"
            onClick={extendRest}
            disabled={pausedNow}
            className="min-h-14 w-full rounded-2xl bg-[#F5F6F8] px-5 text-[17px] font-bold text-[#111111] transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            조금 더 쉴게요 +30초
          </button>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (pausedRef.current) {
                void resumeSession();
                return;
              }
              pauseSession();
            }}
            disabled={resuming}
            className={
              pausedNow
                ? "min-h-14 rounded-2xl bg-[#2563EB] text-[16px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                : "min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold text-[#111111] transition-transform active:scale-[0.98] disabled:opacity-40"
            }
          >
            {resuming ? "재개 중…" : needsResume || paused ? "이어서" : "일시정지"}
          </button>
          <button
            type="button"
            onClick={goNext}
            className="min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold text-[#111111] transition-transform active:scale-[0.98]"
          >
            {phase === "rest" ? "바로 할게요" : "다음 동작"}
          </button>
        </div>

        {onReportIssue || onLater ? (
          <div className="grid grid-cols-2 gap-2">
            {onReportIssue ? (
              <button
                type="button"
                onClick={() => {
                  pauseSession();
                  onReportIssue(snapshot());
                }}
                className="min-h-12 rounded-2xl border border-[#C9CDD2] bg-white text-[15px] font-semibold text-[#111111] transition-transform active:scale-[0.98]"
              >
                운동 중 불편함 기록
              </button>
            ) : (
              <span />
            )}
            {onLater ? (
              <button
                type="button"
                onClick={() => {
                  endOpenBlock("later");
                  pauseSession();
                  // 체키 '알람시계' — 좀 있다 할게요
                  useChekiStore.getState().emit({ type: "postpone" });
                  onLater(snapshot());
                }}
                className="min-h-12 rounded-2xl text-[15px] font-semibold text-[#374151] transition-transform active:scale-[0.98]"
              >
                좀 있다 할게요
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={goPrev}
            className="min-h-11 px-1 text-sm font-semibold text-[#4B5563] transition-transform active:scale-[0.98]"
          >
            이전 동작
          </button>
          <button
            type="button"
            onClick={() => finishAll("finish_button")}
            className="min-h-11 px-1 text-sm font-semibold text-[#111111] underline underline-offset-4 transition-transform active:scale-[0.98]"
          >
            끝내고 기록
          </button>
        </div>
      </footer>

      {overlay ? overlay(controls) : null}
    </div>
  );
}
