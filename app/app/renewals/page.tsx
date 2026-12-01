"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ChevronLeft, Lock, X } from "lucide-react";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import { BACKDROP_TRANSITION, SHEET_SPRING } from "@/lib/motion";
import { getMembers } from "@/lib/db";
import { Member } from "@/lib/types";
import { generateRenewalScript } from "@/lib/template";
import { COPY } from "@/lib/copy";

export default function RenewalsPage() {
  const reduceMotion = useReducedMotion();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Active modal for 상담 문장 보기
  const [selectedRenewalMember, setSelectedRenewalMember] = useState<{
    member: Member;
    script: { text: string };
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const allMembers = await getMembers();
      setMembers(allMembers.filter((m) => m.package_remaining <= 4));
    } catch {
      setLoadError("재등록 상담 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenNextChapter = (member: Member) => {
    const script = generateRenewalScript(
      member.name,
      member.end_state,
      member.package_remaining,
      member.package_total
    );
    setSelectedRenewalMember({ member, script });
  };

  const handleCopyScript = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-[720px] space-y-3">
        <div className="h-8 w-40 animate-pulse rounded bg-subtle" />
        <div className="h-40 animate-pulse rounded-[20px] bg-subtle" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-[720px] rounded-[20px] bg-subtle px-5 py-12 text-center">
        <p className="font-semibold text-red-700">{loadError}</p>
        <button type="button" onClick={() => void loadData()} className="ds-btn-ink mt-4 text-sm">
          다시 시도
        </button>
      </div>
    );
  }

  const isPro = true;

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      <Link
        href="/app/members"
        aria-label="회원 목록으로"
        className="ds-press -ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-subtle"
      >
        <ChevronLeft className="size-6" aria-hidden />
      </Link>

      <header className="space-y-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">{COPY.RENEWALS.PAGE_TITLE}</h1>
        <p className="flex items-center gap-1 text-[13px] text-ink-tertiary">
          <Lock className="size-3.5" aria-hidden />
          원장님만 보여요 · {members.length}명
        </p>
        <p className="text-[15px] text-ink-secondary">{COPY.RENEWALS.PAGE_DESC}</p>
      </header>

      {!isPro && members.length > 1 && (
        <div className="rounded-2xl border border-line px-4 py-3 text-sm text-ink-secondary">
          {COPY.RENEWALS.PRO_LOCK_BANNER}
        </div>
      )}

      {members.length === 0 ? (
        <div className="rounded-[20px] bg-subtle px-5 py-12 text-center">
          <p className="text-[15px] font-semibold">잔여 4회 이하인 회원이 없어요</p>
          <p className="mt-1 text-[13px] text-ink-tertiary">
            잔여 횟수가 4회 이하가 되면 여기에 자동으로 카드가 생겨요.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {members.map((member, index) => {
            const isLocked = !isPro && index > 0;
            const script = generateRenewalScript(
              member.name,
              member.end_state,
              member.package_remaining,
              member.package_total
            );

            if (isLocked) {
              return (
                <li key={member.id} className="ds-card relative overflow-hidden p-5">
                  <div className="select-none space-y-3 opacity-40 blur-sm">
                    <div className="flex items-center justify-between">
                      <div className="text-lg font-bold">{member.name}</div>
                      <div className="text-xs">
                        잔여 {member.package_remaining}회 / {member.package_total}회
                      </div>
                    </div>
                    <div className="rounded-xl bg-subtle p-3">회원 목표: {member.end_state}</div>
                  </div>
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 p-4 text-center">
                    <span className="ds-badge mb-2">Pro 전용</span>
                    <p className="text-[13px] font-semibold">두 번째 카드부터는 Pro 플랜에서 확인할 수 있어요.</p>
                  </div>
                </li>
              );
            }

            return (
              <li key={member.id} className="ds-card space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <MemberAvatar id={member.id} name={member.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/members/${member.id}`} className="block truncate text-[17px] font-bold hover:underline">
                      {member.name}님
                    </Link>
                    <p className="truncate text-[13px] text-ink-tertiary">
                      잔여 {member.package_remaining}회 / 총 {member.package_total}회 · {member.phone}
                    </p>
                  </div>
                </div>
                <p className="text-[13px] text-ink-secondary">목표 · {member.end_state || "설정된 패키지 목표 없음"}</p>
                <p className="rounded-xl bg-subtle px-3.5 py-3 text-[15px] leading-relaxed">{script.text}</p>
                <button
                  type="button"
                  onClick={() => handleOpenNextChapter(member)}
                  className="ds-btn-text -my-2 text-sm"
                >
                  {COPY.RENEWALS.CTA_OPEN_SCRIPT}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedRenewalMember && (
        <motion.div
          className="ds-overlay"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={BACKDROP_TRANSITION}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedRenewalMember(null);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="renewal-script-title"
            className="ds-sheet max-w-xl space-y-5"
            initial={reduceMotion ? false : { y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={SHEET_SPRING}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1 text-[13px] text-ink-tertiary">
                  <Lock className="size-3.5" aria-hidden />
                  재등록 상담 문장 · 원장님만 보여요
                </p>
                <h3 id="renewal-script-title" className="mt-1 text-xl font-bold">
                  {selectedRenewalMember.member.name}님 상담 문장
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRenewalMember(null)}
                aria-label="닫기"
                className="ds-press inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-subtle"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <div className="space-y-2 rounded-2xl bg-subtle p-4">
              <p className="text-xs text-ink-tertiary">수업 끝나기 3분 전, 말로 전하는 문장이에요</p>
              <p className="text-[17px] font-bold leading-relaxed">“{selectedRenewalMember.script.text}”</p>
            </div>

            <p className="text-xs text-ink-tertiary">결제 연동 없이 대화로 다음 챕터를 이어가요.</p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedRenewalMember(null)}
                className="ds-btn-secondary flex-1 text-[15px]"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => handleCopyScript(selectedRenewalMember.script.text)}
                className="ds-btn-primary flex-[2] text-[15px]"
              >
                {copied ? "복사했어요" : "상담 문장 복사"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
