/**
 * 음성 코치의 "미디어 채널" 재생.
 *
 * Web Audio(AudioBufferSourceNode)는 iOS 에서 오디오 세션 카테고리가 ambient 라
 * 아이폰 측면 무음 스위치가 켜져 있으면 소리가 0 이 된다(카카오톡 인앱 브라우저도
 * 같은 제약을 받는다). HTMLMediaElement(<audio>)는 playback 카테고리로 재생되어
 * 무음 스위치의 영향을 받지 않으므로, 사전 녹음 클립은 이 채널을 기본 경로로 쓴다.
 *
 * - 제스처(탭) 안에서 `primeMediaChannels()` 를 동기 호출해 두 채널을 연다.
 * - 이후 타이머에서 `playCountClips` / `playCueClip` 로 재생한다.
 * - 한 채널은 한 번에 한 클립만 재생한다(겹침 방지). 카운트와 멘트는 채널이 달라
 *   서로 겹치지 않고, 멘트는 카운트 뒤로 미뤄 말한다.
 */

import { COUNT_AUDIO_BASE, countClipKeys } from "./count-audio";
import { CUE_AUDIO_BASE, cueClipKey } from "./cue-audio";

export interface MediaClipChannel {
  element: HTMLAudioElement;
  /** 제스처 안에서 한 번 재생에 성공했는지 */
  unlocked: boolean;
  /** 재생을 시도한 클립 URL */
  clip: string | null;
  /** 실험 로그: 지금 붙어 있는 `playing` 리스너를 떼는 함수 */
  detachPlaying?: (() => void) | null;
}

export interface PlayOptions {
  /** 재생이 거부됐을 때(오디오 잠금 등) 호출 — AudioBuffer/말하기 폴백용 */
  onRejected?: () => void;
  /**
   * 실험 로그용: 이 클립이 실제로 소리를 내기 시작했을 때(`playing` 이벤트).
   * 재생 동작은 바꾸지 않고 듣기만 한다. 다음 클립을 틀거나 채널을 멈추면 떨어진다.
   * 같은 요청에서 두 번 불리면 소리가 두 번 난 것(중복 재생)이다.
   */
  onPlaying?: () => void;
}

function detachPlaying(channel: MediaClipChannel): void {
  const detach = channel.detachPlaying;
  channel.detachPlaying = null;
  if (detach) {
    try {
      detach();
    } catch {
      // ignore
    }
  }
}

function attachPlaying(channel: MediaClipChannel, onPlaying: (() => void) | undefined): void {
  detachPlaying(channel);
  if (!onPlaying) return;
  const el = channel.element as HTMLAudioElement & {
    addEventListener?: HTMLAudioElement["addEventListener"];
    removeEventListener?: HTMLAudioElement["removeEventListener"];
  };
  if (typeof el.addEventListener !== "function") return;
  const handler = () => {
    try {
      onPlaying();
    } catch {
      // 로그 실패가 재생을 막으면 안 된다.
    }
  };
  try {
    el.addEventListener("playing", handler);
    channel.detachPlaying = () => el.removeEventListener?.("playing", handler);
  } catch {
    channel.detachPlaying = null;
  }
}

let cueChannel: MediaClipChannel | null = null;
let countChannel: MediaClipChannel | null = null;

function canUseMedia(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof document.createElement === "function" &&
    typeof window !== "undefined"
  );
}

function createChannel(initialUrl: string): MediaClipChannel | null {
  if (!canUseMedia()) return null;
  try {
    const element = document.createElement("audio");
    element.preload = "auto";
    element.setAttribute("playsinline", "");
    (element as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    element.setAttribute("aria-hidden", "true");
    element.style.display = "none";
    element.dataset.clip = initialUrl;
    element.src = initialUrl;
    try {
      element.load();
    } catch {
      // load() 는 없어도 src 대입만으로 재생된다.
    }
    try {
      document.body?.appendChild(element);
    } catch {
      // DOM 밖에서도 재생되는 브라우저가 많다.
    }
    return { element, unlocked: false, clip: initialUrl };
  } catch {
    return null;
  }
}

export function ensureCueChannel(): MediaClipChannel | null {
  cueChannel ??= createChannel(`${CUE_AUDIO_BASE}/prepare-right.wav`);
  return cueChannel;
}

export function ensureCountChannel(): MediaClipChannel | null {
  countChannel ??= createChannel(`${COUNT_AUDIO_BASE}/01.wav`);
  return countChannel;
}

/**
 * 제스처 안에서 호출: 두 채널을 무음으로 한 번 재생해 잠금을 푼다.
 * 실제 재생(prime)은 비동기로 끝나지만, play() 호출 자체가 제스처 안에서 일어나야 한다.
 */
export function primeMediaChannels(): boolean {
  const cue = ensureCueChannel();
  const count = ensureCountChannel();
  let primed = false;
  for (const channel of [cue, count]) {
    if (!channel) continue;
    primed = primeChannel(channel) || primed;
  }
  return primed;
}

function primeChannel(channel: MediaClipChannel): boolean {
  if (channel.unlocked) return true;
  const el = channel.element;
  // 무음 잠금 해제 재생이 지난 카운트의 '소리 남'으로 잡히지 않게 한다.
  detachPlaying(channel);
  try {
    // unlock 중이라는 표시가 남아 있는 동안에만 스스로 멈춘다.
    // (그 사이 실제 재생이 시작되면 playClip 이 표시를 지워 멈추지 않는다)
    el.dataset.unlocking = "1";
    el.muted = true;
    const played = el.play();
    if (played && typeof played.then === "function") {
      played
        .then(() => {
          if (el.dataset.unlocking !== "1") return;
          delete el.dataset.unlocking;
          try {
            el.pause();
            el.currentTime = 0;
          } catch {
            // ignore
          }
          el.muted = false;
          channel.unlocked = true;
        })
        .catch(() => {
          delete el.dataset.unlocking;
          el.muted = false;
        });
    } else {
      delete el.dataset.unlocking;
      el.pause();
      el.muted = false;
      channel.unlocked = true;
    }
    return true;
  } catch {
    delete el.dataset.unlocking;
    el.muted = false;
    return false;
  }
}

function setClip(channel: MediaClipChannel, url: string): void {
  const el = channel.element;
  delete el.dataset.unlocking;
  el.muted = false;
  if (channel.clip !== url) {
    channel.clip = url;
    el.dataset.clip = url;
    el.src = url;
  }
  try {
    el.currentTime = 0;
  } catch {
    // 메타데이터가 아직 없으면 다음 play() 가 처음부터 재생한다.
  }
}

function playUrl(channel: MediaClipChannel, url: string, options?: PlayOptions): void {
  const el = channel.element;
  setClip(channel, url);
  attachPlaying(channel, options?.onPlaying);
  try {
    const played = el.play();
    if (played && typeof played.then === "function") {
      played.catch(() => {
        channel.unlocked = false;
        options?.onRejected?.();
      });
    }
  } catch {
    channel.unlocked = false;
    options?.onRejected?.();
  }
}

/** 채널을 즉시 멈춘다 (일시정지·화면 이탈·새 멘트). */
export function stopChannel(channel: MediaClipChannel | null): void {
  if (!channel) return;
  const el = channel.element;
  el.onended = null;
  detachPlaying(channel);
  try {
    el.pause();
    el.currentTime = 0;
  } catch {
    // ignore
  }
}

export function stopCueMedia(): void {
  stopChannel(cueChannel);
}

export function stopCountMedia(): void {
  stopChannel(countChannel);
}

/** 사전 녹음 안내 멘트(고정 문장)를 미디어 채널로 재생. 파일이 없으면 false. */
export function playCueClip(text: string, options?: PlayOptions & { cancel?: boolean }): boolean {
  const key = cueClipKey(text);
  if (!key) return false;
  const channel = ensureCueChannel();
  if (!channel) return false;
  if (options?.cancel !== false) stopChannel(channel);
  playUrl(channel, `${CUE_AUDIO_BASE}/${key}.wav`, options);
  return true;
}

/**
 * 카운트를 미디어 채널로 재생. 21 이상은 십 단위 → 일 단위 클립을 이어 붙인다.
 * 재생할 클립이 없으면(60 이상) false → 호출부가 AudioBuffer/말하기로 폴백.
 */
export function playCountClips(count: number, options?: PlayOptions): boolean {
  const keys = countClipKeys(count);
  if (!keys || keys.length === 0) return false;
  const channel = ensureCountChannel();
  if (!channel) return false;
  const urls = keys.map((key) => `${COUNT_AUDIO_BASE}/${key}.wav`);
  stopChannel(channel);
  let index = 0;
  const next = () => {
    if (index >= urls.length) {
      channel.element.onended = null;
      return;
    }
    // 소리 시작 시각은 첫 클립(십 단위)만 잰다. 이어 붙는 클립은 같은 카운트다.
    const clipOptions = index === 0 ? options : options ? { ...options, onPlaying: undefined } : options;
    playUrl(channel, urls[index++], clipOptions);
  };
  if (urls.length > 1) {
    channel.element.onended = () => {
      channel.element.onended = null;
      next();
    };
  }
  next();
  return true;
}

/** 미디어 채널을 만들 수 있는 환경인지 (배지·준비 상태 표시용) */
export function hasMediaChannels(): boolean {
  return Boolean(cueChannel || countChannel);
}

/** 테스트 전용: 모듈 싱글턴 초기화 */
export function __resetMediaChannelsForTest(): void {
  if (cueChannel) stopChannel(cueChannel);
  if (countChannel) stopChannel(countChannel);
  cueChannel = null;
  countChannel = null;
}
