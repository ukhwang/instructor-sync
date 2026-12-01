"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { vibrate } from "@/lib/kakao-share";

/* ── 음성 메모: 브라우저 내장 음성 인식(Web Speech API) ──────────────
 * 서버 전송·외부 AI 호출 없이 기기에서 바로 글자로 바꾼다.
 * 지원하지 않는 환경(카카오톡 인앱 브라우저 등)은 입력창 + 키보드 마이크로 안내한다.
 * 인식 결과는 회원이 확인·수정한 뒤에만 제출된다. 고정 문구로 대체하지 않는다. */

type VoiceStatus = "idle" | "recording" | "unsupported";
type ActiveVoiceStatus = Exclude<VoiceStatus, "unsupported">;

const noopSubscribe = () => () => {};
const MAX_RECORDING_SEC = 60;
const MAX_MEMO_CHARS = 500;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: SpeechRecognitionResultLike };
}
interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

const SPEECH_ERROR_MESSAGE: Record<string, string> = {
  "not-allowed": "마이크 사용을 허용해주세요. 아래 칸에 직접 적으셔도 돼요",
  "service-not-allowed": "이 화면에서는 음성 인식을 쓸 수 없어요. 아래 칸에 적어주세요",
  "no-speech": "잘 안 들렸어요. 조금 더 크게 다시 말해주세요",
  "audio-capture": "마이크를 찾을 수 없어요. 아래 칸에 적어주세요",
  network: "음성 인식 연결이 끊겼어요. 아래 칸에 적어주세요",
};

export function useVoiceMemo() {
  // 서버 렌더에서는 "지원"으로 가정하고, 브라우저에서 실제 지원 여부로 맞춘다 (하이드레이션 안전).
  const supported = useSyncExternalStore(noopSubscribe, () => getSpeechRecognition() !== null, () => true);
  const [activeStatus, setStatus] = useState<ActiveVoiceStatus>("idle");
  const status: VoiceStatus = supported ? activeStatus : "unsupported";
  const [text, setTextState] = useState<string>("");
  const [interim, setInterim] = useState<string>("");
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const baseTextRef = useRef<string>("");

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const setText = useCallback((next: string) => {
    setTextState(next.slice(0, MAX_MEMO_CHARS));
  }, []);

  const stop = useCallback(() => {
    clearTimer();
    recognitionRef.current?.stop();
  }, [clearTimer]);

  const start = useCallback(() => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) return;

    let recognition: SpeechRecognitionLike;
    try {
      recognition = new Recognition();
    } catch {
      setErrorMessage("이 화면에서는 음성 인식을 쓸 수 없어요. 아래 칸에 적어주세요");
      return;
    }
    recognition.lang = "ko-KR";
    recognition.continuous = true;
    recognition.interimResults = true;
    baseTextRef.current = text.trim();

    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? "";
        if (result?.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      const joined = [baseTextRef.current, finalText.trim()].filter(Boolean).join(" ");
      setTextState(joined.slice(0, MAX_MEMO_CHARS));
      setInterim(interimText.trim());
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      setErrorMessage(SPEECH_ERROR_MESSAGE[event.error] ?? "음성 인식이 멈췄어요. 아래 칸에 적어주셔도 돼요");
    };
    recognition.onend = () => {
      clearTimer();
      setInterim("");
      setStatus((prev) => (prev === "recording" ? "idle" : prev));
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setErrorMessage("음성 인식을 시작하지 못했어요. 아래 칸에 적어주세요");
      return;
    }
    recognitionRef.current = recognition;

    const startedAt = Date.now();
    setElapsedSec(0);
    setErrorMessage(null);
    setStatus("recording");
    vibrate(20);
    timerRef.current = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSec(seconds);
      if (seconds >= MAX_RECORDING_SEC) {
        clearTimer();
        recognitionRef.current?.stop();
      }
    }, 250);
  }, [clearTimer, text]);

  const toggle = useCallback(() => {
    if (status === "recording") {
      vibrate(15);
      stop();
      return;
    }
    if (status === "unsupported") return;
    start();
  }, [start, status, stop]);

  const reset = useCallback(() => {
    recognitionRef.current?.abort();
    clearTimer();
    setTextState("");
    setInterim("");
    setErrorMessage(null);
    setStatus("idle");
  }, [clearTimer]);

  useEffect(() => {
    return () => {
      clearTimer();
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onend = null;
        recognition.abort();
      }
    };
  }, [clearTimer]);

  return { status, text, interim, setText, elapsedSec, errorMessage, toggle, reset };
}
