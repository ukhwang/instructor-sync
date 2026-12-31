"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, CheckCheck, MessageSquare, Timer } from "lucide-react";
import { toast } from "sonner";

import { ackRiskAlertAction, reviewWorkoutsAction } from "@/app/actions/loop";
import { BodyDiscomfortMap, DiscomfortReportChips } from "@/components/discomfort/BodyDiscomfortMap";
import { createRequestId } from "@/lib/homework-assignment";
import { vibrate } from "@/lib/kakao-share";
import { ackDemoAlert, buildDemoReviewQueue, ensureDemoSeed, reviewDemoWorkout, useDemoLoop } from "@/lib/demo-loop";
import {
  LOOP_FEEL_LABEL,
  RISK_REASON_LABEL,
  alertSeverity,
  reviewPriority,
  sortReviewWorkouts,
  type ReviewQueue,
  type ReviewWorkout,
} from "@/lib/loop-types";
import { cn } from "@/lib/utils";

/* ────────────────────────────────────────────────────────────
 * 원장 홈 "확인할 기록" — 예외 우선(위험 알림·통증 → 정상 → 확인 완료).
 * 정상 완료는 한마디 프리셋을 골라 1탭으로 묶어 확인한다.
 * ──────────────────────────────────────────────────────────── */

export const COMMENT_PRESETS = [
  "잘하고 계세요. 이대로만 해요!",
  "무리하지 말고 편한 범위에서 해주세요.",
  "다음 수업 때 같이 자세를 봐요.",
] as const;

function dayLabel(date: string): string {
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) return date;
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(month)}/${Number(day)}(${weekday})`;
}

function summarize(item: ReviewWorkout): string {
  const done = item.items.filter((entry) => entry.completed).length;
  const total = item.items.length;
  const pain = item.items.find((entry) => (entry.painScore ?? 0) > 0 || entry.numbness);
  const parts: string[] = [];
  if (total > 0) parts.push(`${done}/${total}개 완료`);
  if (!item.discomfortReport) {
    if (pain?.numbness) parts.push("저림 있음");
    else if (pain?.painScore != null) parts.push(`통증 ${pain.painScore}점`);
  }
  if (item.kind === "class") parts.push("수업 기록");
  return parts.join(" · ");
}

const PRIORITY_CHIP: Record<string, string> = {
  alert: "bg-rose-50 text-rose-700",
  pain: "bg-[#FEF3C7] text-[#92400E]",
  normal: "bg-subtle text-ink-secondary",
  done: "bg-subtle text-ink-tertiary",
};

export function ReviewQueueSection({
  queue,
  mode = "live",
}: {
  queue?: ReviewQueue;
  mode?: "live" | "demo";
}) {
  const router = useRouter();
  const demoState = useDemoLoop();
  const [busy, setBusy] = useState<string | null>(null);
  const [preset, setPreset] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "demo") ensureDemoSeed();
  }, [mode]);

  const demoItems = useMemo(
    () => (mode === "demo" ? buildDemoReviewQueue() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, demoState.workouts],
  );

  const items = useMemo(
    () => sortReviewWorkouts(mode === "demo" ? demoItems : queue?.workouts ?? []),
    [demoItems, mode, queue?.workouts],
  );
  const idleMembers = mode === "demo" ? [] : queue?.idleMembers ?? [];

  const exceptionCount = items.filter((item) => {
    const priority = reviewPriority(item);
    return priority === "alert" || priority === "pain";
  }).length;
  const normalItems = items.filter((item) => reviewPriority(item) === "normal" && !item.reviewed);
  const visible = items.filter((item) => reviewPriority(item) !== "done").slice(0, 8);

  const run = async (key: string, work: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(key);
    vibrate(12);
    const ok = await work();
    setBusy(null);
    if (ok) {
      toast.success("확인했어요");
      if (mode === "live") router.refresh();
    }
  };

  const review = (workoutIds: string[], comment: string | null) =>
    run(workoutIds.join(","), async () => {
      if (mode === "demo") {
        for (const id of workoutIds) reviewDemoWorkout(id, comment);
        return true;
      }
      const result = await reviewWorkoutsAction({ workoutIds, comment, requestId: createRequestId() });
      if (!result.ok) {
        toast.error(result.message);
        return false;
      }
      return true;
    });

  const ack = (alertId: string) =>
    run(`ack-${alertId}`, async () => {
      if (mode === "demo") {
        ackDemoAlert(alertId);
        return true;
      }
      const result = await ackRiskAlertAction({ alertId, note: null });
      if (!result.ok) {
        toast.error(result.message);
        return false;
      }
      return true;
    });

  const liveSupported = mode === "demo" || queue !== undefined;

  return (
    <section aria-label="확인할 기록" className="min-w-0 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="ds-section-title">
          확인할 기록
          {exceptionCount > 0 && (
            <span className="ml-1.5 rounded-full bg-rose-50 px-2 py-0.5 align-middle text-xs font-bold tabular-nums text-rose-700">
              먼저 볼 {exceptionCount}
            </span>
          )}
        </h2>
        <span className="text-[13px] text-ink-tertiary">
          {visible.length > 0 ? `${visible.length}건` : "오늘 새 기록 없음"}
        </span>
      </div>

      {!liveSupported ? (
        <p className="rounded-2xl bg-subtle px-4 py-3 text-sm leading-relaxed text-ink-secondary">
          서버에 운동 기록 표가 아직 없어요. 데이터 v2 마이그레이션을 적용하면 회원 기록이 여기에 쌓입니다.
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl bg-subtle px-4 py-4 text-sm leading-relaxed text-ink-secondary">
          확인할 기록이 없어요. 회원이 숙제를 마치면 여기에 먼저 보여 드릴게요.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {visible.map((item) => {
            const priority = reviewPriority(item);
            const unackedAlerts = item.alerts.filter((alert) => !alert.ackedAt);
            const isOpen = expanded === item.workoutId;
            return (
              <li key={item.workoutId} className="py-3">
                <div className="flex items-start gap-3">
                  {item.discomfortReport && item.discomfortReport.entries.length > 0 ? (
                    <BodyDiscomfortMap
                      mode="thumbnail"
                      thumbSize="sm"
                      entries={item.discomfortReport.entries}
                      className="mt-0.5"
                    />
                  ) : (
                    <span
                      className={cn(
                        "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
                        priority === "alert"
                          ? "bg-rose-600 text-white"
                          : priority === "pain"
                            ? "bg-[#D97706] text-white"
                            : "bg-subtle text-ink-secondary",
                      )}
                      aria-hidden
                    >
                      {priority === "alert" ? (
                        <AlertTriangle className="size-4" />
                      ) : priority === "pain" ? (
                        <MessageSquare className="size-4" />
                      ) : (
                        <Check className="size-4" />
                      )}
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-bold">{item.memberName}</span>
                      <span className="text-[13px] tabular-nums text-ink-tertiary">{dayLabel(item.performedOn)}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-bold",
                          PRIORITY_CHIP[priority],
                        )}
                      >
                        {priority === "alert"
                          ? "위험 알림"
                          : priority === "pain"
                            ? "주의 확인"
                            : item.reviewed
                              ? "확인함"
                              : (item.feel ? LOOP_FEEL_LABEL[item.feel] : "기록")}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-ink-secondary">{summarize(item)}</p>

                    {item.discomfortReport && item.discomfortReport.entries.length > 0 && (
                      <div className="mt-1.5">
                        <DiscomfortReportChips report={item.discomfortReport} maxChips={3} showExercise />
                      </div>
                    )}

                    {unackedAlerts.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {unackedAlerts.map((alert) => {
                          const warning = alertSeverity(alert.reason) === "warning";
                          return (
                            <li key={alert.id}>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void ack(alert.id)}
                                className={cn(
                                  "flex min-h-9 items-center gap-1 rounded-full px-3 text-[12px] font-bold transition-transform active:scale-[0.97] disabled:opacity-60",
                                  warning
                                    ? "bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#F59E0B]/40"
                                    : "bg-rose-600 text-white",
                                )}
                              >
                                <AlertTriangle className="size-3.5" aria-hidden />
                                {RISK_REASON_LABEL[alert.reason] ?? alert.reason} · 확인
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {isOpen && (
                      <div className="mt-2 space-y-1.5 rounded-xl bg-subtle px-3 py-2.5">
                        <ul className="space-y-1">
                          {item.items.map((entry) => (
                            <li key={entry.name} className="flex items-center justify-between gap-2 text-[13px]">
                              <span className="truncate font-medium">{entry.name}</span>
                              <span className="shrink-0 tabular-nums text-ink-secondary">
                                {entry.completed ? "완료" : "못함"}
                                {entry.painScore != null ? ` · ${entry.painScore}점` : ""}
                                {entry.numbness ? " · 저림" : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {item.memberNote && (
                          <p className="rounded-lg bg-white px-2.5 py-2 text-[13px] leading-relaxed text-ink-secondary">
                            “{item.memberNote}”
                          </p>
                        )}
                        {item.trainerComment && (
                          <p className="text-[12px] font-semibold text-ink-tertiary">보낸 한마디 · {item.trainerComment}</p>
                        )}
                      </div>
                    )}

                    <div className="mt-1.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          setExpanded(isOpen ? null : item.workoutId);
                        }}
                        className="min-h-9 text-[13px] font-semibold text-ink-tertiary"
                        aria-expanded={isOpen}
                      >
                        {isOpen ? "접기" : "자세히"}
                      </button>
                      {!item.reviewed && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void review([item.workoutId], preset)}
                          className="min-h-9 rounded-full bg-ink px-3.5 text-[13px] font-bold text-white transition-transform active:scale-[0.97] disabled:opacity-60"
                        >
                          {busy === item.workoutId ? "확인 중…" : "확인"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {liveSupported && normalItems.length > 0 && (
        <div className="rounded-2xl bg-subtle p-3.5">
          <p className="text-[13px] font-semibold text-ink-secondary">한마디 남기고 한 번에 확인</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {COMMENT_PRESETS.map((text) => {
              const active = preset === text;
              return (
                <button
                  key={text}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    vibrate(8);
                    setPreset(active ? null : text);
                  }}
                  className={cn(
                    "min-h-11 rounded-xl px-3 text-left text-[13px] font-medium leading-snug transition-transform active:scale-[0.98]",
                    active ? "bg-ink text-white" : "bg-white text-ink-secondary",
                  )}
                >
                  {text}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void review(normalItems.map((item) => item.workoutId), preset)}
            className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[15px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <CheckCheck className="size-4" aria-hidden />
            정상 완료 {normalItems.length}건 확인
          </button>
        </div>
      )}

      {idleMembers.length > 0 && (
        <div className="space-y-1.5 rounded-2xl bg-subtle px-4 py-3">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink-secondary">
            <Timer className="size-3.5" aria-hidden />
            2일 넘게 기록이 없어요
          </p>
          <ul className="space-y-1">
            {idleMembers.map((member) => (
              <li key={member.memberId} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate font-medium">{member.memberName}</span>
                <span className="shrink-0 tabular-nums text-ink-tertiary">
                  {member.days === null ? "기록 없음" : `${member.days}일째`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
