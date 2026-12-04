"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Loader2, Mic, Square } from "lucide-react";

import { reportHomeworkEventAction } from "@/app/actions/member-link";
import { useChekiStore } from "@/stores/cheki-store";
import { vibrate } from "@/lib/kakao-share";
import { createRequestId } from "@/lib/homework-assignment";
import { MEMBER_BODY_AREAS, PAIN_INTENSITY, type PainIntensity } from "@/lib/member-link-schemas";
import { BACKDROP_TRANSITION, SHEET_SPRING } from "@/lib/motion";
import type { HomeworkItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PencilBuddy } from "./PencilBuddy";
import { useVoiceMemo } from "./useVoiceMemo";

/* ────────────────────────────────────────────────────────────
 * 운동 중 바텀시트 (Figma 6-1 아파요 · 6-2 질문 있어요 · 7 좀 있다 할게요)
 * ──────────────────────────────────────────────────────────── */

function Sheet({ children, label, onDismiss }: { children: React.ReactNode; label: string; onDismiss: () => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#111111]/45"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={BACKDROP_TRANSITION}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3"
        initial={reduceMotion ? false : { y: "100%" }}
        animate={{ y: 0 }}
        transition={SHEET_SPRING}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#E8EAED]" aria-hidden />
        {children}
      </motion.div>
    </motion.div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-4 text-[15px] font-semibold transition-colors duration-150 active:scale-[0.98]",
        active ? "border-[#111111] bg-[#111111] text-white" : "border-[#C9CDD2] bg-white text-[#111111]",
      )}
    >
      {children}
    </button>
  );
}

function VoiceNoteField({
  voice,
  placeholder,
}: {
  voice: ReturnType<typeof useVoiceMemo>;
  placeholder: string;
}) {
  const recording = voice.status === "recording";
  const shown = recording && voice.interim ? `${voice.text}${voice.text ? " " : ""}${voice.interim}` : voice.text;
  return (
    <div className="flex items-start gap-3 rounded-[20px] bg-[#F5F6F8] p-3">
      {voice.status !== "unsupported" && (
        <button
          type="button"
          onClick={voice.toggle}
          aria-label={recording ? "말하기 멈추기" : "말로 남기기"}
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-[0.98]",
            recording ? "bg-red-600" : "bg-[#111111]",
          )}
        >
          {recording ? <Square className="size-4 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
        </button>
      )}
      <div className="min-w-0 flex-1">
        <label className="sr-only" htmlFor="sheet-note">메모</label>
        <textarea
          id="sheet-note"
          rows={2}
          value={shown}
          readOnly={recording}
          onChange={(event) => voice.setText(event.target.value)}
          placeholder={placeholder}
          className="w-full resize-none bg-transparent text-[16px] font-semibold leading-relaxed text-[#111111] placeholder:font-medium placeholder:text-[#6B7280] focus:outline-none"
        />
        <p className="text-xs text-[#4B5563]">
          {recording ? `듣고 있어요… ${voice.elapsedSec}초` : voice.errorMessage ?? "말한 내용은 글로 바뀌어요 · 고쳐도 돼요"}
        </p>
      </div>
    </div>
  );
}

export type IssueTab = "pain" | "question";

/** 6-1 · 6-2 */
export function IssueSheet({
  token,
  item,
  onResume,
  onSkipToNextItem,
  onDeferred,
}: {
  token: string;
  item: HomeworkItem | null;
  /** 시트를 닫고 운동을 이어간다 */
  onResume: () => void;
  /** 통증을 보낸 뒤 다음 동작으로 */
  onSkipToNextItem: () => void;
  /** 즉시 저장을 쓸 수 없을 때: 마지막 제출 메모에 붙일 문장 */
  onDeferred: (line: string) => void;
}) {
  const [tab, setTab] = useState<IssueTab>("pain");
  const [areas, setAreas] = useState<string[]>([]);
  const [intensity, setIntensity] = useState<PainIntensity | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sentQuestion, setSentQuestion] = useState(false);
  // 시트 1회 = 요청 1건. 재시도는 같은 id 로 보내 중복 기록이 생기지 않게 한다.
  const [painRequestId] = useState(() => createRequestId());
  const [questionRequestId] = useState(() => createRequestId());
  const voice = useVoiceMemo();

  // 체키 '반창고' — 시트가 '아파요' 탭으로 열릴 때(기본값)와 질문에서 되돌아올 때
  useEffect(() => {
    if (tab === "pain") useChekiStore.getState().emit({ type: "painSelected" });
  }, [tab]);

  const exerciseName = item?.exerciseName || item?.name || "운동";
  const score = PAIN_INTENSITY.find((option) => option.value === intensity)?.score ?? null;
  const note = voice.text.trim() || null;

  const send = async (kind: IssueTab) => {
    if (sending) return;
    setSending(true);
    setMessage(null);
    try {
      const result = await reportHomeworkEventAction({
        token,
        requestId: kind === "pain" ? painRequestId : questionRequestId,
        kind,
        painAreas: kind === "pain" ? areas : [],
        painScore: kind === "pain" ? score : null,
        note: kind === "pain" && note ? `${exerciseName}: ${note}` : note,
      });
      if (result.ok) {
        vibrate([20, 40, 20]);
        if (kind === "pain") onSkipToNextItem();
        else setSentQuestion(true);
        return;
      }
      if (result.deferred) {
        const line =
          kind === "pain"
            ? `[운동 중 통증] ${exerciseName} · ${areas.join(", ")} · ${score}/10${note ? ` · ${note}` : ""}`
            : `[질문] ${note ?? ""}`;
        onDeferred(line);
        if (kind === "pain") onSkipToNextItem();
        else setSentQuestion(true);
        return;
      }
      vibrate([30, 40, 30]);
      setMessage(result.message);
    } catch {
      setMessage("보내지 못했어요. 한 번 더 눌러주세요.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet label={tab === "pain" ? "아파요" : "질문 있어요"} onDismiss={onResume}>
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-[#F5F6F8] p-1">
        {(["pain", "question"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => {
              setTab(value);
              setMessage(null);
            }}
            className={cn(
              "relative min-h-11 rounded-xl text-[15px] font-bold transition-colors",
              tab === value ? "text-[#111111]" : "text-[#4B5563]",
            )}
          >
            {tab === value && (
              <motion.span layoutId="issue-tab" className="absolute inset-0 rounded-xl bg-white" transition={SHEET_SPRING} />
            )}
            <span className="relative">{value === "pain" ? "아파요" : "질문 있어요"}</span>
          </button>
        ))}
      </div>

      {tab === "pain" ? (
        <div className="mt-5 space-y-5">
          <section>
            <h3 className="text-[18px] font-bold">어디가 불편해요?</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {MEMBER_BODY_AREAS.map((area) => (
                <Chip
                  key={area}
                  active={areas.includes(area)}
                  onClick={() => {
                    vibrate(8);
                    setAreas((current) => (current.includes(area) ? current.filter((a) => a !== area) : [...current, area]));
                  }}
                >
                  {area}
                </Chip>
              ))}
            </div>
          </section>
          <section>
            <h3 className="text-[18px] font-bold">얼마나요?</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {PAIN_INTENSITY.map((option) => (
                <Chip
                  key={option.value}
                  active={intensity === option.value}
                  onClick={() => {
                    vibrate(8);
                    setIntensity(option.value);
                  }}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </section>
          <VoiceNoteField voice={voice} placeholder="예: 데드버그 할 때 허리 아래쪽이 찌릿해요" />
          {message && <p role="alert" className="text-[15px] font-semibold text-red-600">{message}</p>}
          <button
            type="button"
            onClick={() => void send("pain")}
            disabled={sending || areas.length === 0 || score === null}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] text-[17px] font-bold text-white transition-transform active:scale-[0.98] disabled:bg-[#ECEEF1] disabled:text-[#6B7280]"
          >
            {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {sending ? "보내는 중…" : "보내고 다음 동작으로"}
          </button>
          <button type="button" onClick={onResume} className="min-h-11 w-full text-[15px] font-semibold text-[#374151]">
            괜찮아요, 계속할게요
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {sentQuestion ? (
            <div className="flex items-start gap-3 rounded-[20px] bg-[#F5F6F8] p-4">
              <PencilBuddy size={44} className="shrink-0" />
              <p className="text-[16px] leading-relaxed">
                원장님께 바로 전했어요.
                <br />
                다음 수업 때 꼭 답해주실 거예요.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <PencilBuddy size={44} className="shrink-0" />
                <p className="rounded-[18px] rounded-tl-md bg-[#F5F6F8] px-4 py-3 text-[16px] leading-relaxed">
                  궁금한 걸 말하거나 적어주세요.
                  <br />
                  원장님께 바로 전해드릴게요.
                </p>
              </div>
              <VoiceNoteField voice={voice} placeholder="예: 브릿지 할 때 발 간격은 어느 정도예요?" />
            </>
          )}
          {message && <p role="alert" className="text-[15px] font-semibold text-red-600">{message}</p>}
          <div className="grid grid-cols-2 gap-2">
            {sentQuestion ? (
              <span />
            ) : (
              <button
                type="button"
                onClick={() => void send("question")}
                disabled={sending || !note}
                className="min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold transition-transform active:scale-[0.98] disabled:opacity-40"
              >
                {sending ? "보내는 중…" : "원장님께 보내기"}
              </button>
            )}
            <button
              type="button"
              onClick={onResume}
              className="min-h-14 rounded-2xl bg-[#2563EB] text-[16px] font-bold text-white transition-transform active:scale-[0.98]"
            >
              {sentQuestion ? "계속하기" : "해결됐어요"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

export interface LaterProgress {
  itemIndex: number;
  setIndex: number;
  completedItemIds: string[];
}

/** 7 · 좀 있다 할게요 */
export function LaterSheet({
  items,
  progress,
  onContinue,
  onEndToday,
}: {
  items: HomeworkItem[];
  progress: LaterProgress;
  onContinue: () => void;
  onEndToday: () => void;
}) {
  return (
    <Sheet label="오늘은 여기까지 할까요?" onDismiss={onContinue}>
      <div className="flex items-start gap-3">
        <PencilBuddy size={52} className="shrink-0" />
        <div>
          <h3 className="text-[22px] font-bold tracking-tight">오늘은 여기까지 할까요?</h3>
          <p className="mt-1 text-[15px] leading-relaxed text-[#374151]">
            괜찮아요. 같은 카톡 링크로 오면
            <br />
            여기서부터 이어져요.
          </p>
        </div>
      </div>

      <section className="mt-5 rounded-[20px] border border-[#E8EAED] p-4">
        <p className="flex items-center gap-1.5 text-[14px] font-bold">
          <Check className="size-4" aria-hidden /> 여기까지 이 폰에 저장돼요
        </p>
        <ul className="mt-3 space-y-3">
          {items.map((item, index) => {
            const done = progress.completedItemIds.includes(item.id);
            const current = !done && index === progress.itemIndex;
            const sets = Math.max(1, item.sets ?? 1);
            const amount = item.reps != null ? `${item.reps}회` : item.durationSec != null ? `${item.durationSec}초` : "";
            return (
              <li key={item.id} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full",
                    done ? "bg-[#111111] text-white" : "border-2 border-[#C9CDD2]",
                  )}
                  aria-hidden
                >
                  {done ? <Check className="size-4" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold">{item.exerciseName}</span>
                  <span className="block text-[13px] text-[#4B5563]">
                    {current && progress.setIndex > 0
                      ? `${sets}세트 중 ${progress.setIndex}세트 했어요`
                      : `${amount ? `${amount} × ` : ""}${sets}세트`}
                  </span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-[#374151]">
                  {done ? "완료" : current ? "이어서" : "남음"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onEndToday}
          className="min-h-14 rounded-2xl bg-[#F5F6F8] text-[16px] font-bold transition-transform active:scale-[0.98]"
        >
          오늘 종료
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="min-h-14 rounded-2xl bg-[#2563EB] text-[16px] font-bold text-white transition-transform active:scale-[0.98]"
        >
          계속하기
        </button>
      </div>
    </Sheet>
  );
}
