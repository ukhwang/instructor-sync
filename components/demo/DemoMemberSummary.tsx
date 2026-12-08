"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { SessionBriefingCard } from "@/components/briefing/SessionBriefingCard";
import { RenewalMetricsPanel } from "@/components/member-progress/RenewalMetricsPanel";
import {
  DEMO_STATUS_META,
  buildDemoBriefing,
  buildDemoRenewalMetrics,
} from "@/lib/demo-seed";
import { cn } from "@/lib/utils";

import { useDemo } from "./DemoProvider";

/**
 * /demo 회원 상세 — 요약 탭.
 * 실제 회원 상세(app/app/members/[id])와 같은 배치(브리핑 → 재등록 지표)를
 * 합성 데이터로 보여 준다. RPC·DB 접근 없음.
 */
export function DemoMemberSummary({ memberId }: { memberId: string }) {
  const demo = useDemo();
  const profile = demo.profiles.find((entry) => entry.seed.id === memberId);
  const briefing = buildDemoBriefing(memberId, new Date());
  const metrics = buildDemoRenewalMetrics(memberId, new Date());

  if (!profile) {
    return (
      <div className="rounded-[20px] bg-subtle px-5 py-12 text-center">
        <p className="font-semibold">체험용 회원을 찾을 수 없어요</p>
        <Link href="/demo/members" className="ds-btn-ink mt-4 text-sm">
          회원 목록으로
        </Link>
      </div>
    );
  }

  const { seed, state, member } = profile;
  const status = DEMO_STATUS_META[seed.status];
  const used = seed.packageTotal - state.packageRemaining;

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/demo/members"
          aria-label="체험 회원 목록으로"
          className="ds-press -ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-subtle"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <span className="ds-badge">체험 · 요약 탭</span>
      </div>

      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <span className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-[#FAD4C8] text-2xl font-bold text-[#7A2E1A]">
            {seed.name.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[26px] font-bold tracking-tight">{seed.name}님</h1>
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", status.chip)}>{status.label}</span>
            </div>
            <p className="mt-0.5 text-[15px] text-ink-tertiary tabular-nums">
              PT {used}/{seed.packageTotal}회 · 잔여 {state.packageRemaining}회
            </p>
          </div>
        </div>
        <p className="text-[15px] text-ink-secondary">목표 · {seed.focus}</p>
      </header>

      <div className="-mx-4 flex border-b border-line px-4" aria-label="체험 회원 상세 탭">
        <span className="relative flex min-h-12 flex-1 items-center justify-center text-[15px] font-bold text-ink">
          요약
          <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-ink" aria-hidden />
        </span>
        <span className="flex min-h-12 flex-1 items-center justify-center text-[15px] font-medium text-ink-tertiary">
          수업 · 숙제 · 기록
        </span>
      </div>

      <section aria-label="수업 전 브리핑" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="ds-section-title">수업 전 브리핑</h2>
          <span className="text-xs text-ink-tertiary">샘플 데이터</span>
        </div>
        {briefing ? <SessionBriefingCard briefing={briefing} variant="detail" /> : null}
      </section>

      <RenewalMetricsPanel memberId={member.id} demo={metrics} />

      <p className="flex items-center justify-between gap-3 rounded-[20px] bg-subtle px-4 py-3 text-[13px] text-ink-tertiary">
        <span className="[word-break:keep-all]">
          실제 센터에서는 이 화면이 원장님 회원의 최근 4주 기록으로 채워져요.
        </span>
        <Link href="/app/members" className="ds-btn-text shrink-0 text-[13px]">
          내 회원 <ChevronRight className="size-4" aria-hidden />
        </Link>
      </p>
    </div>
  );
}
