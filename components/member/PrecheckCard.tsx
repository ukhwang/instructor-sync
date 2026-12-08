"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { savePrecheckAction } from "@/app/actions/loop";
import { saveDemoPrecheck, useDemoLoop } from "@/lib/demo-loop";
import { createRequestId } from "@/lib/homework-assignment";
import { PRECHECK_LABEL, type PrecheckCondition } from "@/lib/loop-types";
import { PRECHECK_CONDITIONS } from "@/lib/loop-schemas";
import { vibrate } from "@/lib/kakao-share";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 회원 링크 상단 "오늘 수업 전 체크" (다음 수업이 24시간 안일 때만)
 *  - 저장은 save_lesson_precheck RPC. 데모 토큰은 브라우저(localStorage)에만.
 * ──────────────────────────────────────────────────────────── */

const PAIN_SCORES = [0, 2, 4, 6, 8, 10] as const;

function timeLabel(startsAt: string): string {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "다음 수업";
  const time = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  const day = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
  return `${day} ${time}`;
}

export function PrecheckCard({
  token,
  nextLesson,
  demo,
}: {
  token: string;
  nextLesson: { startsAt: string; precheck: { condition: PrecheckCondition | null; pain: number | null } | null };
  demo: boolean;
}) {
  const demoState = useDemoLoop();
  const saved = demo ? (demoState.precheck ? { condition: demoState.precheck.condition, pain: demoState.precheck.pain } : null) : nextLesson.precheck;

  const [savedLocal, setSavedLocal] = useState(saved);
  const [editing, setEditing] = useState(!saved);
  const [condition, setCondition] = useState<PrecheckCondition | null>(saved?.condition ?? null);
  const [pain, setPain] = useState<number | null>(saved?.pain ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = (next: PrecheckCondition) => {
    vibrate(10);
    setCondition(next);
    if (next === "good") setPain(null);
    setError(null);
  };

  const submit = async () => {
    if (!condition || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (demo) {
        saveDemoPrecheck({ condition, pain: condition === "good" ? null : pain });
        setSavedLocal({ condition, pain: condition === "good" ? null : pain });
        setEditing(false);
        return;
      }
      const result = await savePrecheckAction({
        token,
        condition,
        pain: condition === "good" ? null : pain,
        requestId: createRequestId(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSavedLocal({ condition, pain: condition === "good" ? null : pain });
      setEditing(false);
    } catch {
      setError("저장하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="오늘 수업 전 체크" className="rounded-[20px] bg-[#F5F6F8] px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#111111]">오늘 수업 전 체크</h2>
        <span className="text-[12px] tabular-nums text-[#6B7280]">{timeLabel(nextLesson.startsAt)} 수업</span>
      </div>

      {!editing && savedLocal ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="min-w-0 text-[14px] font-semibold leading-snug text-[#111111]">
            {savedLocal.condition ? PRECHECK_LABEL[savedLocal.condition] : "체크 완료"}
            {savedLocal.pain != null ? ` · 통증 ${savedLocal.pain}점` : ""}
            <span className="mt-0.5 block text-[12px] font-medium text-[#6B7280]">원장님께 전달됐어요</span>
          </p>
          <button
            type="button"
            onClick={() => {
              vibrate(8);
              setEditing(true);
            }}
            className="min-h-11 shrink-0 px-2 text-[13px] font-bold text-[#2563EB]"
          >
            다시 고르기
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-[13px] leading-relaxed text-[#4B5563]">
            오늘 몸 상태를 미리 알려주시면 원장님이 수업을 준비해요.
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="오늘 몸 상태">
            {PRECHECK_CONDITIONS.map((value) => {
              const active = condition === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => choose(value)}
                  className={cn(
                    "min-h-12 rounded-xl border-2 px-2 text-[13px] font-bold leading-snug transition-transform active:scale-[0.97]",
                    active ? "border-[#111111] bg-white text-[#111111]" : "border-[#E8EAED] bg-white text-[#4B5563]",
                  )}
                >
                  {PRECHECK_LABEL[value]}
                </button>
              );
            })}
          </div>

          {condition && condition !== "good" && (
            <div className="mt-3">
              <p className="text-[13px] font-semibold text-[#374151]">지금 통증은 몇 점인가요?</p>
              <div className="mt-1.5 grid grid-cols-6 gap-1.5">
                {PAIN_SCORES.map((score) => {
                  const active = pain === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${score}점`}
                      onClick={() => {
                        vibrate(8);
                        setPain(score);
                      }}
                      className={cn(
                        "min-h-11 rounded-xl border-2 text-[14px] font-bold tabular-nums transition-transform active:scale-95",
                        active ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-[#E8EAED] bg-white text-[#4B5563]",
                      )}
                    >
                      {score}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 flex justify-between text-[11px] text-[#6B7280]">
                <span>0 안 아픔</span>
                <span>10 매우 아픔</span>
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={!condition || saving}
            onClick={() => void submit()}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] text-[15px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {saving ? "보내는 중…" : "원장님께 알리기"}
          </button>
        </>
      )}
    </section>
  );
}
