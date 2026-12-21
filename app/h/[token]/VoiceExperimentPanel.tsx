"use client";

import { useMemo, useRef, useState } from "react";
import {
  clearVoiceLog,
  conditionLabel,
  formatVoiceLogSummary,
  readVoiceLog,
  summarizeVoiceLog,
  voiceLogStorageFor,
  voiceLogToCsv,
  type VoiceExperimentConfig,
} from "@/lib/voice-coach/voice-log";

/**
 * 음성 코치 시험 모드의 종료 화면.
 * 3문항 설문(1~5점, 건너뛰기 가능) → 요약 → CSV 다운로드·복사·텍스트·초기화.
 * 기록은 이 기기의 localStorage 에만 있다(운영 DB 에 쓰지 않는다).
 */

const QUESTIONS = [
  { key: "q1", label: "따라가기 쉬웠다" },
  { key: "q2", label: "혼자 하는 느낌이 덜했다" },
  { key: "q3", label: "다음에도 이 방식으로 하겠다" },
] as const;

type Answers = { q1: number | null; q2: number | null; q3: number | null };

interface VoiceExperimentPanelProps {
  sessionId: string | null;
  condition: VoiceExperimentConfig;
  reason: "finished" | "closed";
  onSurvey: (answers: Answers | null) => void;
  onContinue: () => void;
}

export function VoiceExperimentPanel({ sessionId, condition, reason, onSurvey, onContinue }: VoiceExperimentPanelProps) {
  const [answers, setAnswers] = useState<Answers>({ q1: null, q2: null, q3: null });
  const [surveyDone, setSurveyDone] = useState(reason !== "finished");
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  // version 이 바뀌면(설문 저장·초기화) 저장소를 다시 읽는다.
  const rows = useMemo(() => {
    void version;
    return readVoiceLog(voiceLogStorageFor(condition));
  }, [version, condition]);
  const csv = useMemo(() => voiceLogToCsv(rows), [rows]);
  const summaryText = useMemo(() => formatVoiceLogSummary(summarizeVoiceLog(rows)), [rows]);
  const sessionRows = sessionId ? rows.filter((row) => row.session_id === sessionId).length : 0;

  const submitSurvey = (skip: boolean) => {
    onSurvey(skip ? null : answers);
    setSurveyDone(true);
    setVersion((v) => v + 1);
  };

  const download = () => {
    try {
      const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${condition.pick ? "voice-log-pick" : "voice-log"}${condition.quick ? "-quick" : ""}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus("다운로드를 시작했어요. 안 되면 '복사'나 아래 글상자를 쓰세요.");
    } catch {
      setStatus("이 브라우저는 다운로드를 막았어요. '복사'나 아래 글상자를 쓰세요.");
    }
  };

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(csv);
        setStatus("복사했어요. 메모장이나 카톡 나에게 보내기에 붙여 넣으세요.");
        return;
      }
    } catch {
      // 아래 글상자 선택 방식으로
    }
    const el = textRef.current;
    if (el) {
      el.focus();
      el.select();
      try {
        const ok = document.execCommand("copy");
        setStatus(ok ? "복사했어요." : "글상자를 길게 눌러 전체 선택 → 복사하세요.");
        return;
      } catch {
        // fall through
      }
    }
    setStatus("글상자를 길게 눌러 전체 선택 → 복사하세요.");
  };

  const clear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearVoiceLog(voiceLogStorageFor(condition));
    setConfirmClear(false);
    setVersion((v) => v + 1);
    setStatus(
      condition.pick
        ? "이 기기의 고른 운동 체험 기록을 지웠어요. 실험 기록은 그대로예요."
        : condition.quick
          ? "이 기기의 빠른 시연 기록을 지웠어요. 실험 기록은 그대로예요."
          : "이 기기의 시험 기록을 지웠어요.",
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),14px)] text-[#111111]" data-testid="voice-experiment-panel">
      <h1 className="text-[22px] font-bold tracking-tight">{reason === "finished" ? "오늘 운동 끝!" : "시험 기록"}</h1>
      <p className="mt-1 break-all text-[12px] text-[#6B7280]">{conditionLabel(condition)}</p>
      {condition.pick ? (
        <p className="mt-1 rounded-lg bg-[#E0F2FE] px-2.5 py-1.5 text-[12px] font-semibold text-[#075985]" data-testid="pick-demo-note">
          원장이 고른 운동으로 한 기록이에요. 기본 숙제 실험 기록과 따로 저장돼요.
        </p>
      ) : condition.quick ? (
        <p className="mt-1 rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[12px] font-semibold text-[#92400E]" data-testid="quick-demo-note">
          빠른 시연 기록이에요. 실험 기록과 따로 저장돼요.
        </p>
      ) : null}

      {!surveyDone ? (
        <section className="mt-4 space-y-4" aria-label="설문">
          <p className="text-[15px] font-semibold">방금 운동은 어땠나요? (1 전혀 아니다 · 5 매우 그렇다)</p>
          {QUESTIONS.map((question) => (
            <div key={question.key}>
              <div className="text-[15px] font-medium">{question.label}</div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={answers[question.key] === score}
                    data-testid={`survey-${question.key}-${score}`}
                    onClick={() => setAnswers((prev) => ({ ...prev, [question.key]: score }))}
                    className={
                      answers[question.key] === score
                        ? "min-h-12 rounded-xl bg-[#2563EB] text-[16px] font-bold text-white"
                        : "min-h-12 rounded-xl bg-[#F5F6F8] text-[16px] font-bold text-[#111111]"
                    }
                  >
                    {score}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => submitSurvey(true)}
              className="min-h-12 rounded-2xl bg-[#F5F6F8] text-[15px] font-semibold text-[#374151]"
            >
              건너뛰기
            </button>
            <button
              type="button"
              data-testid="survey-submit"
              onClick={() => submitSurvey(false)}
              className="min-h-12 rounded-2xl bg-[#111111] text-[15px] font-bold text-white"
            >
              저장
            </button>
          </div>
        </section>
      ) : (
        <section className="mt-4 space-y-3" aria-label="시험 기록">
          <p className="text-[13px] text-[#374151]">
            이 기기에 쌓인 기록 {rows.length}줄 (이번 세션 {sessionRows}줄)
          </p>
          <pre className="whitespace-pre-wrap rounded-xl bg-[#F5F6F8] p-3 text-[12px] leading-relaxed" data-testid="voice-log-summary">
            {summaryText}
          </pre>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={download} className="min-h-12 rounded-2xl bg-[#2563EB] text-[15px] font-bold text-white">
              CSV 다운로드
            </button>
            <button type="button" onClick={() => void copy()} className="min-h-12 rounded-2xl bg-[#F5F6F8] text-[15px] font-bold text-[#111111]">
              CSV 복사
            </button>
          </div>
          {status ? <p className="text-[13px] font-medium text-[#1E40AF]" role="status">{status}</p> : null}
          <textarea
            ref={textRef}
            readOnly
            value={csv}
            data-testid="voice-log-csv"
            className="h-40 w-full rounded-xl border border-[#E5E7EB] p-2 font-mono text-[10px]"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button
            type="button"
            onClick={clear}
            className="min-h-11 w-full rounded-2xl border border-[#F3B4B4] text-[14px] font-semibold text-[#B42318]"
          >
            {confirmClear ? "정말 지울까요? 한 번 더 누르면 지워요" : "기록 초기화 (CSV 백업 뒤에)"}
          </button>
          <button
            type="button"
            data-testid="voice-experiment-continue"
            onClick={onContinue}
            className="min-h-14 w-full rounded-2xl bg-[#111111] text-[16px] font-bold text-white"
          >
            {reason === "finished" ? "기록 화면으로" : "닫기"}
          </button>
        </section>
      )}
    </div>
  );
}
