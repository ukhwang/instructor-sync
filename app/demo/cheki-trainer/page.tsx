import type { Metadata } from "next";
import { ChekiCoach, ChekiReaction } from "@/components/cheki/ChekiCoach";
import { dashboardCue, homeworkCue, memberListCue, type TrainerCue } from "@/lib/cheki/trainer";

export const metadata: Metadata = {
  title: "체키 도우미 미리보기 · 원장 화면",
  robots: { index: false, follow: false },
};

/**
 * 원장 화면 체키(AI 부원장) QA 미리보기 (공개 경로).
 * 로그인 없이 세 자리(대시보드 브리핑·회원 재등록 배너·숙제 출제 시트)에서
 * 도트 체키가 어떤 표정·대사로 앉는지 확인한다. 데이터는 전부 샘플이다.
 */

const 케어: TrainerCue = dashboardCue({
  memberCount: 3,
  careCount: 2,
  painCount: 0,
  lessonCount: 2,
  remainingLessonCount: 2,
  pendingHomeworkCount: 1,
});
const 통증: TrainerCue = dashboardCue({
  memberCount: 3,
  careCount: 2,
  painCount: 1,
  lessonCount: 2,
  remainingLessonCount: 1,
  pendingHomeworkCount: 0,
});
const 평온: TrainerCue = dashboardCue({
  memberCount: 3,
  careCount: 0,
  painCount: 0,
  lessonCount: 0,
  remainingLessonCount: 0,
  pendingHomeworkCount: 0,
});
const 완료: TrainerCue = dashboardCue({
  memberCount: 3,
  careCount: 0,
  painCount: 0,
  lessonCount: 2,
  remainingLessonCount: 0,
  pendingHomeworkCount: 0,
});
const 재등록: TrainerCue = memberListCue({ memberCount: 3, renewalCount: 2 });
const 순항: TrainerCue = memberListCue({ memberCount: 3, renewalCount: 0 });
const 출제대기: TrainerCue = homeworkCue("idle", { exerciseCount: 2 });
const 출제중: TrainerCue = homeworkCue("loading", { exerciseCount: 2 });
const 출제완료: TrainerCue = homeworkCue("ready", { exerciseCount: 2, memberName: "박민호" });

function Caption({ children }: { children: string }) {
  return <p className="text-[11px] font-bold uppercase tracking-wide text-ink-tertiary">{children}</p>;
}

function MockBriefing() {
  return (
    <div className="rounded-[20px] border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold tracking-tight">박민호 님</p>
          <p className="mt-0.5 text-xs text-ink-tertiary">11월 9일 숙제 기준</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-bold ring-1 ring-line-strong">
          <span className="size-2 rounded-full bg-ink" aria-hidden />
          주의
        </span>
      </div>
      <div className="mt-4 rounded-2xl bg-subtle p-3.5">
        <p className="mb-2 text-[13px] font-semibold text-ink-tertiary">체크포인트</p>
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-ink-secondary">숙제 수행</span>
          <span className="font-semibold">2/3세트 보고 · 67%</span>
        </div>
        <p className="mt-3 text-sm text-ink-secondary">
          통증 <b className="text-ink">5/10</b> · 허리·고관절 불편
        </p>
      </div>
    </div>
  );
}

function MockRenewalBanner() {
  return (
    <div className="flex min-h-[72px] items-center gap-3 rounded-[20px] bg-subtle px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">재등록 상담 2명</span>
        <span className="mt-0.5 block text-[13px] text-ink-tertiary">원장님만 보여요</span>
      </span>
      <span className="text-ink-tertiary">›</span>
    </div>
  );
}

function MockHomeworkSheet() {
  return (
    <div className="rounded-t-[28px] border border-line bg-white px-5 pb-4 pt-3">
      <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-[#ECEEF1]" aria-hidden />
      <p className="text-xl font-bold tracking-tight">숙제 내기</p>
      <p className="mt-0.5 text-xs font-medium text-ink-tertiary">원장님은 쓱 보고 보내기만 누르세요</p>
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-3 rounded-2xl bg-subtle px-3.5 py-2.5">
          <span className="flex size-10 items-center justify-center rounded-full bg-brand/10 text-base font-bold text-brand">박</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">박민호</span>
            <span className="block text-xs text-ink-tertiary">PT 8회차</span>
          </span>
        </div>
        <div className="flex gap-3">
          {["버드독", "글루트 브릿지"].map((name) => (
            <div key={name} className="w-40 rounded-[20px] border border-line p-3">
              <div className="mb-2 aspect-video w-full rounded-xl bg-[#111111]" aria-hidden />
              <p className="truncate text-sm font-bold">{name}</p>
              <p className="mt-0.5 truncate text-[11px] text-ink-tertiary">3세트 · 척추 중립</p>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#FEE500] text-base font-bold text-[#191919]">
        카카오톡으로 숙제 보내기 (2개 동작)
      </div>
    </div>
  );
}

function MockShareModal() {
  return (
    <div className="rounded-3xl border border-line bg-white p-5 text-center">
      <ChekiReaction scene="check" className="mb-1" />
      <h3 className="text-lg font-bold text-ink">박민호님 숙제 준비 완료!</h3>
      <p className="mt-1 text-xs text-ink-tertiary">아래 노란 버튼을 누르면 카카오톡으로 바로 공유창이 열립니다</p>
      <div className="mt-3 flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#FEE500] text-sm font-bold text-[#191919]">
        카카오톡으로 바로 공유하기 (탭)
      </div>
    </div>
  );
}

export default function ChekiTrainerPreviewPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">원장 화면 체키 도우미</h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          체키는 원장 화면에서 화면을 떠다니지 않고, 브리핑 카드·안내 배너 안에 앉아 표정과 한 줄로만 말합니다.
          모든 데이터는 샘플이고, 이 화면은 QA 미리보기입니다.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="ds-section-title">상황별 표정</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[케어, 통증, 평온, 완료].map((cue) => (
            <div key={cue.message} className="space-y-1">
              <ChekiCoach cue={cue} />
              <p className="pl-1 text-[11px] text-ink-tertiary">장면 {cue.scene} · {cue.tone}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="ds-section-title">① 오늘 대시보드 · 수업 전 3초 브리핑</h2>
        <div className="rounded-[24px] bg-subtle p-3 sm:p-4">
          <div className="mx-auto w-full max-w-[390px] space-y-3">
            <ChekiCoach cue={케어} />
            <MockBriefing />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="ds-section-title">③ 회원 목록 · 재등록 안내 배너</h2>
        <div className="mx-auto w-full max-w-[390px] space-y-3">
          <ChekiCoach cue={재등록} />
          <MockRenewalBanner />
          <ChekiCoach cue={순항} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="ds-section-title">② 숙제 출제 · 단계별 인라인 도우미</h2>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[390px] space-y-3">
            <Caption>대기 / 만드는 중</Caption>
            <ChekiCoach cue={출제대기} live />
            <ChekiCoach cue={출제중} live />
            <ChekiCoach cue={출제완료} live />
          </div>
          <div className="mx-auto w-full max-w-[390px]">
            <MockHomeworkSheet />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[390px]">
          <Caption>카톡 공유 시 리액션</Caption>
          <MockShareModal />
        </div>
      </section>
    </div>
  );
}
