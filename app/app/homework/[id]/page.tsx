"use client";

import { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import { getHomeworkById, revokeHomework } from "@/lib/db";
import { Homework } from "@/lib/types";
import { getSeoulDateTimeString } from "@/lib/token";
import { COPY } from "@/lib/copy";

export default function HomeworkDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const homeworkId = resolvedParams.id;

  const [homework, setHomework] = useState<Homework | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const hw = await getHomeworkById(homeworkId);
      setHomework(hw);
    } catch {
      setLoadError("숙제 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }, [homeworkId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRevoke = async () => {
    if (!confirm("정말로 이 숙제 링크를 무효화하시겠습니까? 회원이 더 이상 기록을 제출할 수 없습니다.")) {
      return;
    }
    setRevoking(true);
    try {
      await revokeHomework(homeworkId);
      await loadData();
    } finally {
      setRevoking(false);
    }
  };

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const magicUrl = homework ? `${origin}/h/${homework.token}` : "";
  const kakaoMessage = homework
    ? COPY.KAKAO.generateMessage(
        homework.member?.name || "회원",
        homework.why,
        magicUrl
      )
    : "";

  const handleCopyKakao = async () => {
    if (!kakaoMessage) return;
    await navigator.clipboard.writeText(kakaoMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-[720px] space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-subtle" />
        <div className="h-40 animate-pulse rounded-[20px] bg-subtle" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-[720px] rounded-[20px] bg-subtle px-5 py-12 text-center">
        <p className="font-semibold text-red-700">{loadError}</p>
        <button type="button" onClick={() => void loadData()} className="ds-btn-ink mt-4 text-sm">다시 시도</button>
      </div>
    );
  }

  if (!homework) {
    return (
      <div className="mx-auto max-w-[720px] rounded-[20px] bg-subtle px-5 py-12 text-center">
        <h2 className="text-lg font-bold">숙제를 찾을 수 없어요</h2>
        <Link href="/app" className="ds-btn-ink mt-4 text-sm">
          홈으로 돌아가기
        </Link>
      </div>
    );
  }

  const statusBadges: Record<string, { label: string; tone: string }> = {
    draft: { label: "초안", tone: "bg-subtle text-ink-secondary" },
    sent: { label: "보냄 · 아직 안 열어봄", tone: "bg-subtle text-ink-secondary" },
    opened: { label: "열어봄", tone: "bg-subtle text-ink" },
    logged: { label: "기록 완료", tone: "bg-ink text-white" },
    revoked: { label: "링크 끔", tone: "bg-subtle text-ink-tertiary line-through" },
  };
  const badge = statusBadges[homework.status] || statusBadges.sent;
  const memberId = homework.member_id ?? homework.member?.id ?? "";
  const memberName = homework.member?.name || "회원";

  return (
    <div className="mx-auto max-w-[720px] space-y-8">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={memberId ? `/app/members/${memberId}` : "/app"}
          aria-label="뒤로"
          className="ds-press -ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-subtle"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <div className="flex items-center gap-1">
          {homework.member_id && (
            <Link
              href={`/app/homework/new?memberId=${encodeURIComponent(homework.member_id)}&sourceHomeworkId=${encodeURIComponent(homework.id)}`}
              className="ds-btn-text text-sm text-ink-secondary"
            >
              같은 숙제 다시 내기
            </Link>
          )}
          {homework.member_id && (
            <Link href={`/app/session/${homework.member_id}`} className="ds-btn-text text-sm">
              수업 준비 보기
            </Link>
          )}
        </div>
      </div>

      <header className="space-y-3">
        <div className="flex items-center gap-3">
          <MemberAvatar id={memberId || homework.id} name={memberName} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-[24px] font-bold tracking-tight">{memberName}님의 운동숙제</h1>
            <span className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.tone}`}>
              {badge.label}
            </span>
          </div>
        </div>
        <p className="text-xs text-ink-tertiary">
          만든 시각 {getSeoulDateTimeString(homework.created_at)} · 만료 {getSeoulDateTimeString(homework.token_expires_at)}
        </p>
      </header>

      <section className="space-y-1.5 rounded-[20px] bg-subtle p-5">
        <p className="text-xs font-semibold text-ink-tertiary">이 숙제를 드리는 이유</p>
        <p className="text-[18px] font-bold leading-relaxed">“{homework.why}”</p>
      </section>

      <section className="space-y-3">
        <h2 className="ds-section-title">
          동작 <span className="ml-1 text-sm font-medium text-ink-tertiary">{homework.items?.length || 0}개</span>
        </h2>
        <ol className="divide-y divide-line border-y border-line">
          {homework.items?.map((item, idx) => (
            <li key={item.id || idx} className="flex items-start gap-3 py-3.5">
              <span className="w-6 shrink-0 pt-0.5 text-[13px] font-bold tabular-nums text-ink-tertiary">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[16px] font-bold">{item.name}</p>
                {item.cue && <p className="text-[13px] text-ink-tertiary">{item.cue}</p>}
              </div>
              <span className="shrink-0 text-[13px] font-semibold text-ink-secondary">
                {item.target_sets}세트 {item.target_reps}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {homework.opening_line && (
        <section className="space-y-1.5 rounded-[20px] border border-line p-5">
          <p className="text-xs font-semibold text-ink-tertiary">다음 수업 첫마디</p>
          <p className="text-[15px] font-bold leading-relaxed">“{homework.opening_line}”</p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="ds-section-title">회원 링크 · 카톡 공유</h2>
        <input
          type="text"
          readOnly
          value={magicUrl}
          aria-label="회원 숙제 링크"
          className="ds-input text-[13px] text-ink-secondary"
        />
        <div className="flex gap-2">
          <a
            href={magicUrl}
            target="_blank"
            rel="noreferrer"
            className="ds-btn-secondary flex-1 text-[15px]"
          >
            <ExternalLink className="size-4" aria-hidden />
            새 창 열기
          </a>
          <button
            type="button"
            onClick={handleCopyKakao}
            className="ds-btn-primary flex-[2] text-[15px]"
          >
            {copied ? "복사했어요" : "카톡 문구 복사"}
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="ds-section-title">
          회원 기록 <span className="ml-1 text-sm font-medium text-ink-tertiary">{homework.logs?.length || 0}건</span>
        </h2>
        {homework.logs && homework.logs.length > 0 ? (
          <ul className="space-y-2">
            {homework.logs.map((log) => {
              const kindLabels: Record<string, { label: string; tone: string }> = {
                complete: { label: "완료", tone: "bg-ink text-white" },
                partial: { label: "일부 수행", tone: "bg-subtle text-ink" },
                cant: { label: "못 함", tone: "bg-subtle text-ink-secondary" },
                pain: { label: "통증", tone: "bg-red-50 text-red-700" },
                note: { label: "메모", tone: "bg-subtle text-ink-secondary" },
              };
              const kindBadge = log.payload?.question
                ? { label: "회원 질문", tone: "bg-ink text-white" }
                : log.kind === "pain" && log.payload?.source === "live"
                  ? { label: `운동 중 통증${log.payload.pain_level ? ` ${log.payload.pain_level}/10` : ""}`, tone: "bg-red-50 text-red-700" }
                  : (log.kind && kindLabels[log.kind]) || kindLabels.note;

              return (
                <li key={log.id} className="ds-card space-y-1.5 p-4">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${kindBadge.tone}`}>
                      {kindBadge.label}
                    </span>
                    <span className="text-xs text-ink-tertiary">{getSeoulDateTimeString(log.created_at)}</span>
                  </div>
                  {log.payload?.note && (
                    <p className="text-[15px] font-semibold">“{log.payload.note}”</p>
                  )}
                  {log.kind === "partial" && log.payload?.completed_items?.length ? (
                    <p className="text-[13px] text-ink-secondary">
                      수행했다고 답한 동작: {log.payload.completed_items
                        .map((itemId) => homework.items?.find((item) => item.id === itemId)?.name)
                        .filter(Boolean)
                        .join(", ") || `${log.payload.completed_items.length}개`}
                    </p>
                  ) : null}
                  {log.payload?.pain_area && (
                    <p className="text-[15px] font-semibold text-red-700">
                      통증 부위/내용: “{log.payload.pain_area}”
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-2xl bg-subtle py-6 text-center text-sm text-ink-tertiary">
            아직 회원이 남긴 기록이 없어요
          </p>
        )}
      </section>

      {homework.status !== "revoked" && (
        <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[13px] text-ink-tertiary">
            링크를 끄면 회원은 이 링크로 더 이상 기록을 남길 수 없어요.
          </span>
          <button
            type="button"
            onClick={handleRevoke}
            disabled={revoking}
            className="ds-btn-text shrink-0 text-sm text-red-600 disabled:opacity-40"
          >
            {revoking ? "처리 중..." : "숙제 링크 끄기"}
          </button>
        </div>
      )}
    </div>
  );
}
