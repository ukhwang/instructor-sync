"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, Delete, Globe, Loader2, MoreHorizontal, Volume2, VolumeX } from "lucide-react";

import { verifyMemberPhoneAction } from "@/app/actions/member-link";
import { unlockAudioFromGesture } from "@/app/h/[token]/VoiceCoachSession";
import { copyToClipboard, vibrate } from "@/lib/kakao-share";
import { BACKDROP_TRANSITION, CARD_SPRING, POP_SPRING, PRESS_SCALE } from "@/lib/motion";
import { loadCountAudio, playCountAudio } from "@/lib/voice-coach/count-audio";
import { playCountClips, primeMediaChannels } from "@/lib/voice-coach/media-audio";
import { BuddySays, PencilBuddy, StepDots } from "./PencilBuddy";

/* ────────────────────────────────────────────────────────────
 * 회원 첫 진입 화면 (Figma 0 · 1-1 · 1-2 · 1-5 · '안 들린다면' 팝업)
 * ──────────────────────────────────────────────────────────── */

const screenClass =
  "mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-6 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),20px)] text-[#111111]";

function PrimaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: PRESS_SCALE }}
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-5 text-[17px] font-bold text-white disabled:bg-[#ECEEF1] disabled:text-[#6B7280]"
    >
      {children}
    </motion.button>
  );
}

/* ── 0 · 카카오톡 안에서 열었을 때 ─────────────────────────── */

export function isKakaoInAppBrowser(userAgent: string): boolean {
  return /KAKAOTALK/i.test(userAgent);
}

export function ExternalBrowserScreen({ onStayHere }: { onStayHere: () => void }) {
  const [copied, setCopied] = useState(false);
  const steps = [
    { label: "오른쪽 아래 … 버튼을 눌러요", icon: MoreHorizontal },
    { label: "'다른 브라우저로 열기'를 골라요", icon: Globe },
    { label: "열린 화면에서 시작해요", icon: Check },
  ];

  const openExternal = () => {
    vibrate(10);
    // 카카오톡 인앱 브라우저가 지원하는 '외부 브라우저로 열기' 주소
    window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(window.location.href)}`;
  };

  const copyLink = async () => {
    const ok = await copyToClipboard(window.location.href);
    setCopied(ok);
  };

  return (
    <main className={screenClass}>
      <PencilBuddy size={64} className="mt-6" />
      <h1 className="mt-5 text-[28px] font-bold leading-tight tracking-tight">Safari에서 열어주세요</h1>
      <p className="mt-2 text-[16px] leading-relaxed text-[#374151]">
        카카오톡 안에서는 버디 목소리와
        <br />
        화면 켜두기가 제대로 동작하지 않아요.
      </p>

      <section className="mt-7 rounded-[20px] bg-[#F5F6F8] p-5">
        <p className="text-[15px] font-bold">버튼이 안 되면 이렇게 해주세요</p>
        <ol className="mt-3 space-y-3">
          {steps.map((step, index) => (
            <li key={step.label} className="flex items-center gap-3">
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold">
                {index + 1}
              </span>
              <span className="flex-1 text-[15px] text-[#111111]">{step.label}</span>
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-white">
                <step.icon className="size-4" aria-hidden />
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[13px] text-[#4B5563]">아이폰은 오른쪽 아래 공유 버튼 → Safari로 열기</p>
      </section>

      <div className="mt-auto space-y-2 pt-8">
        <PrimaryButton onClick={openExternal}>Safari · Chrome으로 열기</PrimaryButton>
        <button
          type="button"
          onClick={() => void copyLink()}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold transition-transform active:scale-[0.98]"
        >
          <Copy className="size-4" aria-hidden />
          {copied ? "링크를 복사했어요" : "링크 복사하기"}
        </button>
        <button
          type="button"
          onClick={onStayHere}
          className="min-h-11 w-full text-sm font-semibold text-[#4B5563] underline underline-offset-4"
        >
          카카오톡에서 그냥 할게요
        </button>
      </div>
    </main>
  );
}

/* ── 1-1 · 휴대폰 뒷자리 4자리 ──────────────────────────────── */

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"] as const;

export function PhoneCheckScreen({
  token,
  memberName,
  step,
  totalSteps,
}: {
  token: string;
  memberName: string;
  step: number;
  totalSteps: number;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [shake, setShake] = useState(0);
  const [pending, startTransition] = useTransition();
  const submittingRef = useRef(false);

  const givenName = /^[가-힣]{3,4}$/.test(memberName.trim()) ? memberName.trim().slice(1) : memberName.trim();

  const submit = (value: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    startTransition(async () => {
      const result = await verifyMemberPhoneAction({ token, last4: value });
      submittingRef.current = false;
      if (result.ok) {
        vibrate([20, 40, 20]);
        router.refresh();
        return;
      }
      vibrate([30, 40, 30]);
      setError(result.message);
      setLocked(!result.retryable);
      setDigits("");
      setShake((count) => count + 1);
    });
  };

  const press = (key: (typeof KEYPAD)[number]) => {
    if (pending || locked || key === "") return;
    vibrate(8);
    setError(null);
    if (key === "back") {
      setDigits((current) => current.slice(0, -1));
      return;
    }
    if (digits.length >= 4) return;
    const next = digits + key;
    setDigits(next);
    if (next.length === 4) submit(next);
  };

  return (
    <main className={screenClass}>
      <StepDots step={step} total={totalSteps} />
      <div className="mt-6">
        <BuddySays>
          처음 보는 폰이네요.
          <br />
          {givenName}님 맞는지만 확인할게요.
        </BuddySays>
      </div>

      <h1 className="mt-8 text-[24px] font-bold tracking-tight">휴대폰 번호 뒷자리 4자리</h1>

      <motion.div
        key={shake}
        className="mt-5 grid grid-cols-4 gap-3"
        initial={shake > 0 && !reduceMotion ? { x: -8 } : false}
        animate={{ x: 0 }}
        transition={POP_SPRING}
        aria-live="polite"
        aria-label={`${digits.length}자리 입력됨`}
      >
        {[0, 1, 2, 3].map((index) => {
          const filled = index < digits.length;
          const active = index === digits.length && !pending;
          return (
            <span
              key={index}
              className={
                active
                  ? "flex h-16 items-center justify-center rounded-2xl border-2 border-[#111111] bg-white text-[28px] font-bold"
                  : "flex h-16 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[28px] font-bold"
              }
            >
              {filled ? digits[index] : active ? <span className="h-7 w-0.5 bg-[#111111]" aria-hidden /> : null}
            </span>
          );
        })}
      </motion.div>

      <div className="mt-3 min-h-6 text-[15px] font-semibold" role="alert">
        {pending ? (
          <span className="inline-flex items-center gap-1.5 text-[#374151]">
            <Loader2 className="size-4 animate-spin" aria-hidden /> 확인하고 있어요
          </span>
        ) : error ? (
          <span className="text-red-600">{error}</span>
        ) : null}
      </div>

      <div className="mt-auto grid grid-cols-3 gap-y-2 pb-2" aria-label="숫자 키패드">
        {KEYPAD.map((key, index) =>
          key === "" ? (
            <span key={`empty-${index}`} />
          ) : (
            <button
              key={key}
              type="button"
              onClick={() => press(key)}
              disabled={pending || locked}
              aria-label={key === "back" ? "지우기" : key}
              className="flex min-h-16 items-center justify-center rounded-2xl text-[26px] font-semibold transition-transform active:scale-[0.98] active:bg-[#F5F6F8] disabled:opacity-40"
            >
              {key === "back" ? <Delete className="size-6" aria-hidden /> : key}
            </button>
          ),
        )}
      </div>
    </main>
  );
}

/* ── 1-2 · 버디 인사 ───────────────────────────────────────── */

export function BuddyIntroScreen({
  memberName,
  step,
  totalSteps,
  onNext,
}: {
  memberName: string;
  step: number;
  totalSteps: number;
  onNext: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const givenName = /^[가-힣]{3,4}$/.test(memberName.trim()) ? memberName.trim().slice(1) : memberName.trim();
  return (
    <main className={screenClass}>
      <StepDots step={step} total={totalSteps} />
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={CARD_SPRING}
          className="rounded-[24px] bg-[#F5F6F8] px-6 py-5"
        >
          <p className="text-[20px] font-bold">{givenName}님, 반가워요!</p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-[#374151]">
            저는 체키예요.
            <br />
            옆에서 차근차근 도와드릴게요!
          </p>
        </motion.div>
        <motion.div
          initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={POP_SPRING}
          className="mt-6"
        >
          <PencilBuddy size={112} />
        </motion.div>
        <p className="mt-8 text-[24px] font-bold leading-snug">
          원장님이
          <br />
          운동숙제를 보냈어요!
        </p>
      </div>
      <PrimaryButton onClick={onNext}>다음</PrimaryButton>
    </main>
  );
}

/* ── 1-5 · 소리 확인 + '안 들린다면' 팝업 ───────────────────── */

export function SoundCheckScreen({
  step,
  totalSteps,
  onHeard,
}: {
  step: number;
  totalSteps: number;
  /** 소리를 들었다 → 이미 열린 오디오를 운동 화면이 이어서 쓴다 */
  onHeard: (ctx: AudioContext | null) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [ctx, setCtx] = useState<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);
  const [played, setPlayed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  /** 사용자 탭 안에서 오디오를 열고 '하나, 둘, 셋'을 들려준다 (운동 중과 같은 카운트 소리) */
  const playSample = async () => {
    if (playing) return;
    setPlaying(true);
    vibrate(10);
    // 이 탭(사용자 제스처) 안에서 HTML5 <audio> 채널을 먼저 연다.
    primeMediaChannels();
    const audio = ctx ?? (await unlockAudioFromGesture());
    setCtx(audio);
    const bank = audio ? await loadCountAudio(audio) : new Map<string, AudioBuffer>();
    const speakFallback = (count: number, index: number) => {
      const sources = playCountAudio(audio, bank, count);
      if (sources) return;
      try {
        const utterance = new SpeechSynthesisUtterance(["하나", "둘", "셋"][index]);
        utterance.lang = "ko-KR";
        window.speechSynthesis?.speak(utterance);
      } catch {
        // 소리 합성을 못 쓰는 브라우저 — 팝업 안내로 돕는다.
      }
    };
    [1, 2, 3].forEach((count, index) => {
      const id = window.setTimeout(() => {
        // 1순위: 미디어 채널(아이폰 무음 스위치에서도 들린다)
        if (!playCountClips(count, { onRejected: () => speakFallback(count, index) })) {
          speakFallback(count, index);
        }
        if (index === 2) {
          setPlaying(false);
          setPlayed(true);
        }
      }, index * 700);
      timersRef.current.push(id);
    });
  };

  return (
    <main className={screenClass}>
      <StepDots step={step} total={totalSteps} />
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <h1 className="text-[26px] font-bold tracking-tight">버디 목소리가 들리나요?</h1>
        <motion.button
          type="button"
          onClick={() => void playSample()}
          whileTap={{ scale: PRESS_SCALE }}
          aria-label="눌러서 들어보기"
          className="mt-8 flex size-44 items-center justify-center rounded-full bg-[#EEF3FF]"
        >
          <motion.span
            key={playing ? "playing" : "idle"}
            initial={reduceMotion || !playing ? false : { scale: 0.92 }}
            animate={{ scale: 1 }}
            transition={POP_SPRING}
            className="flex size-32 items-center justify-center rounded-full bg-[#2563EB] text-white"
          >
            {playing ? <Loader2 className="size-10 animate-spin" aria-hidden /> : <Volume2 className="size-12" aria-hidden />}
          </motion.span>
        </motion.button>
        <p className="mt-4 text-[16px] font-bold text-[#2563EB]">{played ? "한 번 더 들어보기" : "눌러서 들어보기"}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            vibrate(8);
            setHelpOpen(true);
          }}
          className="min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold transition-transform active:scale-[0.98]"
        >
          안 들려요
        </button>
        <button
          type="button"
          onClick={() => {
            vibrate(12);
            onHeard(ctx);
          }}
          className="min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold transition-transform active:scale-[0.98]"
        >
          들려요
        </button>
      </div>

      <AnimatePresence>
        {helpOpen && (
          <motion.div
            key="sound-help"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 px-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={BACKDROP_TRANSITION}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sound-help-title"
              className="w-full max-w-sm rounded-[24px] bg-white p-6"
              initial={reduceMotion ? false : { y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 8, opacity: 0 }}
              transition={CARD_SPRING}
            >
              <h2 id="sound-help-title" className="flex items-center gap-2 text-[20px] font-bold">
                <VolumeX className="size-5" aria-hidden /> 안 들린다면
              </h2>
              <ul className="mt-4 space-y-2 text-[16px] leading-relaxed text-[#374151]">
                <li>· 아이폰 옆면 무음 스위치를 꺼주세요</li>
                <li>· 볼륨 버튼으로 소리를 키워주세요</li>
                <li>· 카카오톡 안이라면 Safari·Chrome으로 열어주세요</li>
              </ul>
              <div className="mt-6">
                <PrimaryButton
                  onClick={() => {
                    setHelpOpen(false);
                    void playSample();
                  }}
                >
                  확인했어요
                </PrimaryButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
