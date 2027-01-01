"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Loader2, Mic, Square } from "lucide-react";

import { reportHomeworkDiscomfortAction, reportHomeworkEventAction } from "@/app/actions/member-link";
import { DiscomfortPicker } from "@/components/discomfort/DiscomfortPicker";
import { useChekiStore } from "@/stores/cheki-store";
import {
  formatDiscomfortEntryTag,
  type DiscomfortEntry,
} from "@/lib/discomfort/body-maps";
import { vibrate } from "@/lib/kakao-share";
import { createRequestId } from "@/lib/homework-assignment";
import { BACKDROP_TRANSITION, SHEET_SPRING } from "@/lib/motion";
import type { HomeworkItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PencilBuddy } from "./PencilBuddy";
import { useVoiceMemo } from "./useVoiceMemo";

/* ────────────────────────────────────────────────────────────
 * 운동 중 바텀시트 (불편함 기록 · 질문 있어요 · 좀 있다 할게요)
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

/** 운동 중 불편함 기록 · 질문 있어요 */
export function IssueSheet({
  token,
  item,
  onResume,
  onSkipToNextItem,
  onDeferred,
  initialEntries = [],
  onStopToday,
  onRecorded,
  onRedFlag,
}: {
  token: string;
  item: HomeworkItem | null;
  /** 시트를 닫고 운동을 이어간다 */
  onResume: () => void;
  /** 불편함 기록을 보낸 뒤 다음 동작으로 */
  onSkipToNextItem: () => void;
  /** 즉시 저장을 쓸 수 없을 때: 마지막 제출 메모에 붙일 문장 */
  onDeferred: (line: string) => void;
  /** 이미 운동 중 남긴 기록(수정·추가용) */
  initialEntries?: DiscomfortEntry[];
  /** 찌릿·저림(레드플래그) 시 오늘 운동 즉시 종료 → 완료 화면 프리필 */
  onStopToday?: () => void;
  /** 기록 성공(또는 오프라인 유예) 시 완료 설문 프리필용 콜백 */
  onRecorded?: (entries: DiscomfortEntry[], note: string | null) => void;
  /** 찌릿·저림 선택 시 음성 코치 즉시 일시정지 등 */
  onRedFlag?: () => void;
}) {
  const [tab, setTab] = useState<IssueTab>("pain");
  const [entries, setEntries] = useState<DiscomfortEntry[]>(() => initialEntries);
  const [userPainScore, setUserPainScore] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sentQuestion, setSentQuestion] = useState(false);
  // 시트 1회 = 요청 1건. 재시도는 같은 id 로 보내 중복 기록이 생기지 않게 한다.
  const [painRequestId] = useState(() => createRequestId());
  const [questionRequestId] = useState(() => createRequestId());
  const voice = useVoiceMemo();

  // 체키 '반창고' — 시트가 '불편함 기록' 탭으로 열릴 때(기본값)와 질문에서 되돌아올 때
  useEffect(() => {
    if (tab === "pain") useChekiStore.getState().emit({ type: "painSelected" });
  }, [tab]);

  const exerciseName = item?.exerciseName || item?.name || "운동";
  const note = voice.text.trim() || null;
  const hasTingle = entries.some((entry) => entry.symptom === "tingle");

  const send = async (kind: IssueTab) => {
    if (sending) return;
    setSending(true);
    setMessage(null);
    try {
      if (kind === "pain") {
        const result = await reportHomeworkDiscomfortAction({
          token,
          requestId: painRequestId,
          report: { version: 1, entries },
          note: note ? `${exerciseName}: ${note}` : null,
        });
        if (result.ok) {
          vibrate([20, 40, 20]);
          onRecorded?.(entries, note);
          if (hasTingle && onStopToday) onStopToday();
          else onSkipToNextItem();
          return;
        }
        if (result.deferred) {
          const tags = entries.map(formatDiscomfortEntryTag).join(", ");
          const line = `[운동 중 불편함] ${exerciseName} · ${tags}${note ? ` · ${note}` : ""}`;
          onDeferred(line);
          onRecorded?.(entries, note);
          if (hasTingle && onStopToday) onStopToday();
          else onSkipToNextItem();
          return;
        }
        vibrate([30, 40, 30]);
        setMessage(result.message);
        return;
      }

      const result = await reportHomeworkEventAction({
        token,
        requestId: questionRequestId,
        kind: "question",
        painAreas: [],
        painScore: null,
        note,
      });
      if (result.ok) {
        vibrate([20, 40, 20]);
        setSentQuestion(true);
        return;
      }
      if (result.deferred) {
        onDeferred(`[질문] ${note ?? ""}`);
        setSentQuestion(true);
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
    <Sheet label={tab === "pain" ? "불편함 기록" : "질문 있어요"} onDismiss={onResume}>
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
            <span className="relative">{value === "pain" ? "불편함 기록" : "질문 있어요"}</span>
          </button>
        ))}
      </div>

      {tab === "pain" ? (
        <div className="mt-4 space-y-4">
          <DiscomfortPicker
            entries={entries}
            onChange={setEntries}
            source="live"
            contextItem={{
              homeworkItemId: item?.id ?? null,
              exerciseId: item?.exerciseId ?? null,
              exerciseName: item?.exerciseName || item?.name || null,
            }}
            userPainScore={userPainScore}
            onUserPainScoreChange={setUserPainScore}
            onRedFlag={onRedFlag}
          />
          <VoiceNoteField voice={voice} placeholder="예: 글루트 브릿지 할 때 오른쪽 허리가 시큰해요" />
          {message && <p role="alert" className="text-[15px] font-semibold text-red-600">{message}</p>}
          <button
            type="button"
            onClick={() => void send("pain")}
            disabled={sending || entries.length === 0}
            className={cn(
              "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-[17px] font-bold text-white transition-transform active:scale-[0.98] disabled:bg-[#ECEEF1] disabled:text-[#6B7280]",
              hasTingle ? "bg-rose-600" : "bg-[#2563EB]",
            )}
          >
            {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {sending ? "보내는 중…" : hasTingle ? "기록 보내고 운동 멈추기" : "보내고 다음 동작으로"}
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
