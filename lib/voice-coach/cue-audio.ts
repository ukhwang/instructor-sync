/**
 * 고정 안내 멘트 사전 녹음 파일 — "반대쪽 준비하세요", "휴식 30초입니다" 같은
 * 코치가 정해진 문장을 말할 때 쓴다.
 *
 * 카카오톡 인앱 브라우저(안드로이드 WebView)와 일부 iOS 인앱 브라우저는
 * `speechSynthesis` 가 조용히 무음이 된다. 그래서 고정 멘트는 미리 만든
 * `.wav`(public/audio/cues) 를 받아 두고 오디오 클록에 맞춰 바로 재생한다.
 * 원장님이 고른 동적 코칭 멘트처럼 파일이 없는 문장만 말하기 합성으로 폴백한다.
 *
 * 파일은 MeloTTS(MIT) 한국어 목소리로 만든다: scripts/melo/build-phrases.mjs → 문장 목록,
 * GitHub Actions(.github/workflows/melo-samples.yml) → public/audio/{counts,cues}/*.wav (22.05kHz mono).
 * 동작 이름·"다음은 OO입니다"·운동 DB 코칭 태그는 phrase-clips.ts 에서 찾는다.
 */

import { PHRASE_CLIPS } from "./phrase-clips";

export const CUE_AUDIO_BASE = "/audio/cues";

export interface CueClip {
  /** 파일 이름(확장자 제외) */
  key: string;
  /** 실제로 읽어 줄 문장 */
  text: string;
}

export const CUE_CLIPS: readonly CueClip[] = [
  { key: "prepare-right", text: "반대쪽 오른쪽 준비하세요" },
  { key: "rest-5", text: "휴식 5초입니다" },
  { key: "rest-10", text: "휴식 10초입니다" },
  { key: "rest-15", text: "휴식 15초입니다" },
  { key: "rest-20", text: "휴식 20초입니다" },
  { key: "rest-25", text: "휴식 25초입니다" },
  { key: "rest-30", text: "휴식 30초입니다" },
  { key: "rest-40", text: "휴식 40초입니다" },
  { key: "rest-45", text: "휴식 45초입니다" },
  { key: "rest-60", text: "휴식 60초입니다" },
  { key: "rest-90", text: "휴식 90초입니다" },
  { key: "countdown-3", text: "3" },
  { key: "countdown-2", text: "2" },
  { key: "countdown-1", text: "1" },
  { key: "cue-posture", text: "자세 유지" },
  { key: "cue-breath", text: "천천히 호흡" },
  { key: "left-10", text: "10초 남았습니다" },
  { key: "left-20", text: "20초 남았습니다" },
  { key: "left-30", text: "30초 남았습니다" },
  { key: "left-40", text: "40초 남았습니다" },
  { key: "left-50", text: "50초 남았습니다" },
  { key: "next-generic", text: "다음 동작입니다" },
];

/** 이름 클립이 없는 동작으로 넘어갈 때 쓰는 안내 */
export const NEXT_GENERIC_CUE_TEXT = "다음 동작입니다";

/** 버티기·휴식 중 "N초 남았습니다" 를 말할 수 있는 초 */
export const REMAINING_CUE_SECONDS: readonly number[] = [10, 20, 30, 40, 50];

/** 말할 때는 영문 괄호 이름을 뗀다: "버드독 (Bird Dog)" → "버드독" */
export function spokenExerciseName(name: string): string {
  return name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

export function nextExerciseCueText(name: string): string {
  return `다음은 ${spokenExerciseName(name)}입니다`;
}

export function remainingCueText(seconds: number): string {
  return `${seconds}초 남았습니다`;
}

/** 문장 비교용 정규화 — 괄호·마침표·중복 공백을 없앤다. */
export function normalizeCueText(text: string): string {
  return text
    .replace(/[()（）]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim();
}

const CUE_BY_TEXT = new Map(CUE_CLIPS.map((clip) => [normalizeCueText(clip.text), clip.key]));

/** 고정 멘트면 파일 키, 아니면 null (말하기 합성으로 폴백) */
export function cueClipKey(text: string): string | null {
  const normalized = normalizeCueText(text);
  return CUE_BY_TEXT.get(normalized) ?? PHRASE_CLIPS[normalized] ?? null;
}

export function cueAudioUrl(key: string): string {
  return `${CUE_AUDIO_BASE}/${key}.wav`;
}

export type CueAudioBank = Map<string, AudioBuffer>;

type FetchLike = (input: string) => Promise<{ ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }>;

function decodeAudioData(ctx: AudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    // 구형 iOS Safari 는 콜백형만 지원한다.
    const maybe = ctx.decodeAudioData(bytes, resolve, reject);
    if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
  });
}

/** 고정 멘트 클립을 모두 받아 디코딩한다. 실패한 클립은 조용히 건너뛴다. */
export async function loadCueAudio(
  ctx: AudioContext | null,
  options: { fetchImpl?: FetchLike | null; baseUrl?: string; texts?: readonly string[] } = {},
): Promise<CueAudioBank> {
  const bank: CueAudioBank = new Map();
  if (!ctx || typeof ctx.decodeAudioData !== "function") return bank;
  const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? (fetch as unknown as FetchLike) : null);
  if (!fetchImpl) return bank;
  const base = options.baseUrl ?? CUE_AUDIO_BASE;

  // 고정 멘트 + 이번 세션에 나올 동작 이름·코칭 태그만 받는다(전체 문장은 너무 많다).
  const keys = new Set(CUE_CLIPS.map(({ key }) => key));
  for (const text of options.texts ?? []) {
    const key = cueClipKey(text);
    if (key) keys.add(key);
  }

  await Promise.all(
    [...keys].map(async (key) => {
      try {
        const response = await fetchImpl(`${base}/${key}.wav`);
        if (!response.ok) return;
        const bytes = await response.arrayBuffer();
        const buffer = await decodeAudioData(ctx, bytes);
        if (buffer && buffer.duration > 0) bank.set(key, buffer);
      } catch {
        // 이 클립만 건너뛴다.
      }
    }),
  );

  return bank;
}

/**
 * 고정 멘트를 즉시 재생한다. 준비된 클립이 없으면 null 을 돌려
 * 호출부가 말하기 합성으로 폴백하게 한다.
 */
export function playCueAudio(
  ctx: AudioContext | null,
  bank: CueAudioBank,
  text: string,
  when?: number,
): AudioBufferSourceNode[] | null {
  if (!ctx || bank.size === 0) return null;
  const key = cueClipKey(text);
  if (!key) return null;
  const buffer = bank.get(key);
  if (!buffer) return null;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(when ?? ctx.currentTime);
  return [source];
}
