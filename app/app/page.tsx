import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { getMembers, getAllHomeworks } from "@/lib/db-server";
import { getSeoulDateTimeString } from "@/lib/token";
import { buildCareQueue, CARE_QUEUE_LABELS } from "@/lib/care-queue";
import { QuickAssignTrigger } from "@/components/homework/QuickAssignTrigger";
import { DashboardBriefingSection, DashboardBriefingSkeleton } from "@/components/briefing/DashboardBriefingSection";
import { ChekiCoach } from "@/components/cheki/ChekiCoach";
import { dashboardCue } from "@/lib/cheki/trainer";
import { getTodayLessons } from "@/lib/schedule-server";
import type { LessonBlock } from "@/lib/schedule-schemas";
import { formatTime } from "@/lib/schedule-display";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import { UrgentBanner } from "@/components/dashboard/UrgentBanner";
import { ReviewQueueSection } from "@/components/review/ReviewQueueSection";
import {
  formatDiscomfortEntryTag,
  maxDiscomfortSymptom,
  pickTopDiscomfortEntry,
} from "@/lib/discomfort/body-maps";
import { alertSeverity } from "@/lib/loop-types";
import { getReviewQueue } from "@/lib/loop-server";
import type { HomeworkStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

function pickNextLesson(lessons: LessonBlock[]): LessonBlock | null {
  const nowMs = Date.now();
  return lessons.find((lesson) => lesson.status === "scheduled" && Date.parse(lesson.endsAt) > nowMs) ?? null;
}

/** 타임라인 '지금' 선이 들어갈 위치 (지금 이후 시작하는 첫 수업 앞) */
function nowMarkerIndex(lessons: LessonBlock[]): number {
  const nowMs = Date.now();
  const index = lessons.findIndex((lesson) => Date.parse(lesson.startsAt) > nowMs);
  return index === -1 ? lessons.length : index;
}

function currentSeoulClock(): { time: string; date: string } {
  const now = new Date();
  return {
    time: formatTime(now.toISOString()),
    date: new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "long",
      day: "numeric",
      weekday: "long",
    }).format(now),
  };
}

const HOMEWORK_STATUS_LABEL: Record<HomeworkStatus, string> = {
  draft: "초안",
  sent: "보냄 · 아직 안 열어봄",
  opened: "열어봄 · 기록 전",
  logged: "기록 남김",
  revoked: "링크 끔",
  assigned: "보냄",
  in_progress: "하는 중",
  completed: "완료",
  expired: "링크 만료",
};

export default async function TrainerDashboardPage() {
  // These authenticated Supabase reads are independent. Starting them together
  // removes one network round trip from the dashboard's server-render time.
  // 스케줄 조회 실패(마이그레이션 미적용 등)는 대시보드를 막지 않되, 로그로 남긴다.
  const [members, homeworks, todayLessons] = await Promise.all([
    getMembers(),
    getAllHomeworks(),
    getTodayLessons().catch((error: unknown): LessonBlock[] => {
      console.error("[dashboard] 오늘 수업 조회 실패", error instanceof Error ? error.message : "unknown");
      return [];
    }),
  ]);
  // 확인할 기록: 새 표(데이터 v2)가 없는 DB 에서는 supported:false 로 조용히 빠진다.
  const review = await getReviewQueue().catch(() => ({ supported: false, queue: { workouts: [], idleMembers: [] } }));
  const careQueue = buildCareQueue(members, homeworks);

  // 3초 브리핑 대상: 오늘 아직 끝나지 않은 다음 수업 회원 → 없으면 케어 큐 1순위
  const nextLesson = pickNextLesson(todayLessons);
  const primaryMemberId = nextLesson?.memberId ?? careQueue[0]?.member?.id ?? members[0]?.id ?? null;
  const briefingTitle = nextLesson ? `${formatTime(nextLesson.startsAt)} 수업 3초 브리핑` : "수업 전 3초 브리핑";

  // Calculate Funnel Metrics
  const totalHomeworks = homeworks.length;
  const openedHomeworks = homeworks.filter(
    (h) => h.status === "opened" || h.status === "logged"
  ).length;
  const loggedHomeworks = homeworks.filter((h) => h.status === "logged").length;
  const openRate =
    totalHomeworks > 0 ? Math.round((openedHomeworks / totalHomeworks) * 100) : 0;
  const logRate =
    openedHomeworks > 0 ? Math.round((loggedHomeworks / openedHomeworks) * 100) : 0;

  // 긴급 배너: tingle/danger(빨강) → sharp/warning(노랑) → 기존 통증 뱃지
  const scheduledLessons = todayLessons.filter((lesson) => lesson.status === "scheduled");
  const painLesson = scheduledLessons.find((lesson) => lesson.badge === "pain");
  const unackedWorkouts = review.queue.workouts.filter((w) => !w.reviewed || w.alerts.some((a) => !a.ackedAt));
  const dangerWorkout = unackedWorkouts.find(
    (w) =>
      maxDiscomfortSymptom(w.discomfortReport) === "tingle" ||
      w.alerts.some((a) => !a.ackedAt && alertSeverity(a.reason) === "danger"),
  );
  const warningWorkout = unackedWorkouts.find(
    (w) =>
      maxDiscomfortSymptom(w.discomfortReport) === "sharp" ||
      w.alerts.some((a) => !a.ackedAt && alertSeverity(a.reason) === "warning"),
  );
  const dangerLesson = scheduledLessons.find((lesson) => lesson.discomfortTone === "danger");
  const warningLesson = scheduledLessons.find((lesson) => lesson.discomfortTone === "warning");

  let urgentBanner: { tone: "danger" | "warning" | "default"; href: string; message: string } | null = null;
  if (dangerWorkout) {
    const top = dangerWorkout.discomfortReport ? pickTopDiscomfortEntry(dangerWorkout.discomfortReport.entries) : null;
    urgentBanner = {
      tone: "danger",
      href: `/app/session/${dangerWorkout.memberId}`,
      message: top
        ? `${dangerWorkout.memberName}님 · ${formatDiscomfortEntryTag(top)} (운동 중단 후 전문가/병원 확인 권장)`
        : `${dangerWorkout.memberName}님 · 확인이 필요한 불편 기록이 도착했어요`,
    };
  } else if (dangerLesson) {
    urgentBanner = {
      tone: "danger",
      href: `/app/session/${dangerLesson.memberId}`,
      message: `${dangerLesson.memberName}님 · ${dangerLesson.discomfortSummary ?? "찌릿·저림"} (운동 중단 후 전문가/병원 확인 권장)`,
    };
  } else if (warningWorkout) {
    const top = warningWorkout.discomfortReport ? pickTopDiscomfortEntry(warningWorkout.discomfortReport.entries) : null;
    urgentBanner = {
      tone: "warning",
      href: `/app/session/${warningWorkout.memberId}`,
      message: top
        ? `${warningWorkout.memberName}님 · ${formatDiscomfortEntryTag(top)} 주의 확인`
        : `${warningWorkout.memberName}님 · 시큰·걸림 주의 기록이 있어요`,
    };
  } else if (warningLesson) {
    urgentBanner = {
      tone: "warning",
      href: `/app/session/${warningLesson.memberId}`,
      message: `${warningLesson.memberName}님 · ${warningLesson.discomfortSummary ?? "시큰·걸림"} 주의 확인`,
    };
  } else if (painLesson) {
    urgentBanner = {
      tone: "default",
      href: `/app/session/${painLesson.memberId}`,
      message: `${painLesson.memberName}님이 불편 기록을 남겼어요${painLesson.homeworkSummary ? ` · ${painLesson.homeworkSummary}` : ""}`,
    };
  }

  // 체키(AI 부원장) 한마디 — 숫자만 넘기고 표정·대사는 lib/cheki/trainer.ts 가 고른다.
  const chekiCue = dashboardCue({
    memberCount: members.length,
    careCount: careQueue.length,
    painCount: scheduledLessons.filter((lesson) => lesson.badge === "pain").length,
    lessonCount: todayLessons.length,
    remainingLessonCount: scheduledLessons.length,
    pendingHomeworkCount: homeworks.filter(
      (homework) =>
        homework.status === "sent" ||
        homework.status === "opened" ||
        homework.status === "assigned" ||
        homework.status === "in_progress",
    ).length,
  });
  const clock = currentSeoulClock();
  const markerAt = nowMarkerIndex(todayLessons);
  const careMemberIds = new Set(careQueue.map((entry) => entry.member.id));
  const sideMembers = [
    ...careQueue.map((entry) => entry.member),
    ...members.filter((member) => !careMemberIds.has(member.id)),
  ].slice(0, 6);

  const nowLine = (
    <li key="now-marker" aria-label={`지금 ${clock.time}`} className="flex items-center gap-3 py-1">
      <span className="w-12 shrink-0 text-xs font-bold tabular-nums text-ink">{clock.time}</span>
      <span className="size-2 shrink-0 rounded-full bg-ink" aria-hidden />
      <span className="h-px flex-1 bg-ink" aria-hidden />
    </li>
  );

  return (
    <div className="space-y-10">
      {/* 머리말: 오늘 + 날짜 */}
      <header className="flex items-end justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-tight">오늘</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-ink-tertiary">{clock.date}</span>
          <div className="hidden lg:block">
            <QuickAssignTrigger
              members={members}
              buttonLabel="숙제 보내기"
              buttonClassName="ds-btn-secondary text-sm"
            />
          </div>
        </div>
      </header>

      {urgentBanner && (
        <UrgentBanner
          href={urgentBanner.href}
          message={urgentBanner.message}
          tone={urgentBanner.tone}
        />
      )}

      {(review.supported || review.queue.workouts.length > 0) && (
        <div className="rounded-[20px] bg-white lg:border lg:border-line lg:p-5">
          <ReviewQueueSection queue={review.queue} />
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-6">        {/* ① 오늘 수업 타임라인 (D-1 / E-1 왼쪽) */}
        <section aria-label="오늘 수업" className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="ds-section-title">
              {clock.date.replace(/\s\S+요일$/, "")}{" "}
              <span className="ml-1 text-sm font-medium text-ink-tertiary">수업 {todayLessons.length}개</span>
            </h2>
            <Link href="/app/schedules" className="text-sm font-semibold text-ink-tertiary hover:text-ink">
              주간 스케줄
            </Link>
          </div>

          {todayLessons.length === 0 ? (
            <Link
              href="/app/schedules"
              className="ds-card ds-press flex min-h-24 flex-col items-center justify-center gap-1 p-5 text-center"
            >
              <span className="text-[15px] font-semibold">오늘 예약된 수업이 없어요</span>
              <span className="text-sm text-ink-tertiary">스케줄에서 빈 시간을 눌러 예약하세요</span>
            </Link>
          ) : (
            <ol className="space-y-3">
              {todayLessons.map((lesson, index) => {
                const done = lesson.status !== "scheduled";
                const isNext = nextLesson?.id === lesson.id;
                const row = (
                  <li key={lesson.id} className="flex items-start gap-3">
                    <span className={`w-12 shrink-0 pt-4 text-[15px] font-bold tabular-nums ${done ? "text-ink-tertiary" : "text-ink-secondary"}`}>
                      {formatTime(lesson.startsAt)}
                    </span>
                    {isNext ? (
                      <div className="min-w-0 flex-1 rounded-[20px] border-2 border-ink bg-white p-4">
                        <Link href={`/app/schedules?lesson=${lesson.id}`} className="flex items-center gap-3">
                          <MemberAvatar id={lesson.memberId} name={lesson.memberName} size="md" />
                          <span className="min-w-0">
                            <span className="block truncate text-lg font-bold">{lesson.memberName}님</span>
                            <span className="block truncate text-[13px] text-ink-tertiary">
                              다음 수업 · 잔여 {lesson.packageRemaining}회
                            </span>
                          </span>
                        </Link>
                        {lesson.homeworkSummary && (
                          <p className="mt-3 rounded-xl bg-subtle px-3.5 py-3 text-[15px] leading-relaxed">
                            {lesson.homeworkSummary}
                          </p>
                        )}
                        <a href="#briefing" className="ds-btn-primary mt-3 w-full text-[15px]">
                          브리핑 보기
                        </a>
                      </div>
                    ) : (
                      <div className={`ds-card flex min-w-0 flex-1 items-center gap-3 p-4 ${done ? "opacity-60" : ""}`}>
                        <Link href={`/app/schedules?lesson=${lesson.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                          <MemberAvatar id={lesson.memberId} name={lesson.memberName} size="sm" />
                          <span className="min-w-0">
                            <span className="block truncate text-[15px] font-bold">{lesson.memberName}님</span>
                            <span className="block truncate text-[13px] text-ink-tertiary">
                              {lesson.status === "completed"
                                ? `수업 완료 · ${lesson.homeworkSummary || "숙제 기록 없음"}`
                                : lesson.status === "no_show"
                                  ? "노쇼"
                                  : lesson.homeworkSummary || "숙제 없음"}
                            </span>
                          </span>
                        </Link>
                        {!done && lesson.badge === "none" && (
                          <Link
                            href={`/app/homework/new?memberId=${encodeURIComponent(lesson.memberId)}`}
                            className="ds-btn-text shrink-0"
                          >
                            숙제 보내기
                          </Link>
                        )}
                        {!done && lesson.badge === "pain" && (
                          <Link href={`/app/session/${lesson.memberId}`} className="ds-btn-text shrink-0 text-red-600">
                            통증 확인
                          </Link>
                        )}
                      </div>
                    )}
                  </li>
                );
                return index === markerAt ? [nowLine, row] : [row];
              })}
              {markerAt === todayLessons.length && nowLine}
            </ol>
          )}
        </section>

        {/* ② 3초 브리핑 (E-1 가운데) */}
        <div id="briefing" className="min-w-0 scroll-mt-6 lg:rounded-[20px] lg:bg-subtle lg:p-4">
          <ChekiCoach cue={chekiCue} className="mb-3" />
          {primaryMemberId ? (
            <Suspense key={primaryMemberId} fallback={<DashboardBriefingSkeleton title={briefingTitle} />}>
              <DashboardBriefingSection memberId={primaryMemberId} title={briefingTitle} />
            </Suspense>
          ) : (
            <section aria-label="수업 전 3초 AI 브리핑" className="space-y-3">
              <h2 className="ds-section-title">수업 전 3초 브리핑</h2>
              <Link href="/app/members" className="ds-card ds-press flex min-h-24 items-center justify-center p-5 text-sm text-ink-tertiary">
                회원을 등록하면 수업 전 브리핑이 여기에 떠요
              </Link>
            </section>
          )}
        </div>

        {/* ③ 회원 (E-1 오른쪽) — 확인할 회원 먼저 */}
        <section aria-label="확인할 회원" className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="ds-section-title">
              회원 <span className="ml-1 text-sm font-medium text-ink-tertiary">{members.length}명</span>
            </h2>
            <Link href="/app/members" className="text-sm font-semibold text-ink-tertiary hover:text-ink">
              전체 보기
            </Link>
          </div>
          {sideMembers.length === 0 ? (
            <Link href="/app/members" className="ds-card ds-press flex min-h-20 items-center justify-center p-5 text-sm text-ink-tertiary">
              첫 회원을 등록해 주세요
            </Link>
          ) : (
            <ul className="divide-y divide-line">
              {sideMembers.map((member) => {
                const entry = careQueue.find((item) => item.member.id === member.id);
                return (
                  <li key={member.id}>
                    <Link href={`/app/members/${member.id}`} className="ds-press flex min-h-16 items-center gap-3 py-2">
                      <MemberAvatar id={member.id} name={member.name} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{member.name}님</span>
                        <span className="block truncate text-[13px] text-ink-tertiary">
                          {entry ? entry.reasons.map((reason) => CARE_QUEUE_LABELS[reason]).join(" · ") : member.end_state || "목표 미설정"}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] text-ink-tertiary">잔여 {member.package_remaining}회</span>
                      {entry && <span className="size-1.5 shrink-0 rounded-full bg-ink" aria-label="확인 필요" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 아래: 숙제 흐름 + 최근 숙제 (틈틈이 보는 정보) */}
      <div className="grid gap-10 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6">
        <section aria-label="숙제 흐름" className="min-w-0 space-y-3">
          <h2 className="ds-section-title">숙제 흐름</h2>
          <div className="grid grid-cols-3 gap-2">
            <div className="min-w-0 rounded-2xl bg-subtle p-3.5 sm:p-4">
              <p className="text-xs text-ink-tertiary">링크 열람</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums sm:text-2xl">{openRate}<span className="ml-0.5 text-sm font-medium">%</span></p>
              <p className="text-[11px] text-ink-tertiary">{openedHomeworks}/{totalHomeworks}건</p>
            </div>
            <div className="min-w-0 rounded-2xl bg-subtle p-3.5 sm:p-4">
              <p className="text-xs text-ink-tertiary">열람 후 기록</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums sm:text-2xl">{logRate}<span className="ml-0.5 text-sm font-medium">%</span></p>
              <p className="text-[11px] text-ink-tertiary">완료+못함</p>
            </div>
            <Link href="/app/renewals" className="ds-press min-w-0 rounded-2xl bg-subtle p-3.5 sm:p-4">
              <p className="text-xs text-ink-tertiary">재등록 상담</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums sm:text-2xl">
                {careQueue.filter((entry) => entry.reasons.includes("consultation")).length}
                <span className="ml-0.5 text-sm font-medium">명</span>
              </p>
              <p className="text-[11px] text-ink-tertiary">원장님만 보여요</p>
            </Link>
          </div>
        </section>

        <section aria-label="최근 숙제" className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="ds-section-title">최근 숙제</h2>
            <Link href="/app/homework/new" className="text-sm font-semibold text-ink-tertiary hover:text-ink">
              + 숙제 링크 만들기
            </Link>
          </div>
          {homeworks.length === 0 ? (
            <div className="rounded-2xl bg-subtle px-5 py-10 text-center">
              <p className="text-[15px] font-semibold">아직 보낸 숙제가 없어요</p>
              <Link href="/app/homework/new" className="ds-btn-ink mt-4 text-sm">
                첫 숙제 링크 만들기
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {homeworks.map((hw) => {
                const memberId = hw.member_id ?? hw.memberId ?? hw.member?.id ?? "";
                const memberName = hw.member?.name || "회원";
                return (
                  <li key={hw.id} className="flex items-center gap-3 py-3">
                    <MemberAvatar id={memberId || hw.id} name={memberName} size="sm" />
                    <Link href={`/app/homework/${hw.id}`} className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-bold">{memberName}</span>
                        <span className={`shrink-0 text-xs ${hw.status === "logged" ? "font-bold text-ink" : "text-ink-tertiary"}`}>
                          {HOMEWORK_STATUS_LABEL[hw.status]}
                        </span>
                      </span>
                      <span className="block truncate text-[13px] text-ink-tertiary">
                        {hw.items && hw.items.length > 0
                          ? hw.items.map((item) => item.name).join(" · ")
                          : hw.why}
                        {hw.created_at ? ` · ${getSeoulDateTimeString(hw.created_at)}` : ""}
                      </span>
                    </Link>
                    {memberId && (
                      <Link href={`/app/session/${memberId}`} className="ds-btn-text shrink-0 text-[13px]">
                        수업 준비
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
