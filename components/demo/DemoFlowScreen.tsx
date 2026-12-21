"use client";

import {
  ArrowRight,
  ClipboardCheck,
  MessageCircle,
  Pencil,
  Smartphone,
  Volume2,
  VolumeX,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { resetDemoLoopPlan, saveDemoPlan, useDemoLoop } from "@/lib/demo-loop";
import { demoVoicePath, sanitizeDemoPick, type DemoPickItem } from "@/lib/demo-pick";
import { DEMO_HOMEWORK_TOKEN, DEMO_MEMBER_HOMEWORK_PATH, DEMO_MEMBER_SEEDS, DEMO_TRAINER } from "@/lib/demo-seed";

import { DEMO_VOICE_QUICK_CHOICES, DemoVoiceExercisePicker } from "./DemoVoiceExercisePicker";
import { ExerciseMetaCard, TempoTierLegend } from "./ExerciseTempoTags";

/* ────────────────────────────────────────────────────────────
 * 시연용 '회원 입장에서 체험해 보기' 화면 (/demo/flow).
 *
 * 원장이 숙제를 만들고 → 카톡으로 전달되고 → 회원이 링크를 열어 음성 코칭을
 * 들으며 운동하고 → 체크·설문 → 원장 화면에서 확인하는 흐름을 한 장에 보여 준다.
 * 로그인 없이 데모 데이터(/h/demo-token)만 쓰며 운영 DB 에는 쓰지 않는다.
 * ──────────────────────────────────────────────────────────── */

export const DEMO_VOICE_ON_PATH = `${DEMO_MEMBER_HOMEWORK_PATH}?exp=1&voice=on`;
export const DEMO_VOICE_OFF_PATH = `${DEMO_MEMBER_HOMEWORK_PATH}?exp=1&voice=off`;
export const DEMO_VOICE_QUICK_PATH = `${DEMO_MEMBER_HOMEWORK_PATH}?exp=1&voice=on&quick=1`;

/** /h/demo-token 숙제의 동작 (서버 데모 숙제 buildPublicDemoHomework 와 같은 순서) */
const DEMO_TOKEN_EXERCISES = ["버드독", "글루트 브릿지", "데드버그"] as const;

const SAMPLE_WHY = "허리를 받쳐 주는 깊은 복근을 깨워서, 오래 앉아 있어도 덜 뻐근하게 만드는 동작이에요.";

function StepCard({
  step,
  title,
  icon,
  children,
}: {
  step: number;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="relative rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-white p-4 md:p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
          {step}
        </span>
        <span className="text-ink" aria-hidden>
          {icon}
        </span>
        <h2 className="text-base font-bold text-ink md:text-lg">{title}</h2>
      </div>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-[var(--ui-text-secondary)]">{children}</div>
    </li>
  );
}

function ActionLink({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={
        primary
          ? "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-white transition-transform active:scale-[0.98]"
          : "flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--ui-border)] bg-white px-4 text-sm font-bold text-ink transition-transform active:scale-[0.98]"
      }
    >
      {children}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

/** 카톡 대화창처럼 보이는 숙제 전달 미리보기 */
function KakaoPreview({ memberName, why }: { memberName: string; why: string }) {
  return (
    <div className="rounded-2xl bg-[#B2C7DA] p-3" aria-label="카카오톡으로 전달되는 숙제 미리보기">
      <p className="mb-2 text-center text-[11px] font-semibold text-[#3B4A5A]">카카오톡 미리보기 (예시)</p>
      <div className="flex items-start gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-white text-xs font-bold text-ink">
          원장
        </span>
        <div className="min-w-0 space-y-1.5">
          <p className="text-[11px] font-semibold text-[#3B4A5A]">{DEMO_TRAINER.name} 원장</p>
          <div className="max-w-[300px] whitespace-pre-line rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[13px] leading-relaxed text-[#111]">
            {`${memberName}님, 오늘 수업 고생하셨습니다.\n\n이번 주 숙제 전달드립니다:\n"${why}"\n\n아래 링크에서 동작 확인하시고, 수업 전까지 편하게 기록 한 줄 남겨주세요.\n(로그인 없이 제출됩니다)`}
          </div>
          <div className="max-w-[300px] overflow-hidden rounded-2xl rounded-tl-sm bg-white">
            <div className="bg-[#FEE500] px-3 py-2 text-[13px] font-bold text-[#191919]">오늘의 운동숙제</div>
            <div className="px-3 py-2">
              <p className="text-[13px] font-semibold text-[#111]">{DEMO_TRAINER.studioName}</p>
              <p className="text-[12px] text-[#555]">동작 영상 · 음성 코칭 · 기록 한 줄</p>
              <p className="mt-1 truncate text-[11px] text-[#888]">{DEMO_MEMBER_HOMEWORK_PATH}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DemoFlowScreen() {
  const loop = useDemoLoop();
  const memberName = loop.plan?.memberName ?? DEMO_MEMBER_SEEDS[0]?.name ?? "회원";
  const why = loop.plan?.why?.trim() ? loop.plan.why : SAMPLE_WHY;
  const pickedItems = sanitizeDemoPick(
    (loop.plan?.items ?? []).map((item) => ({ name: item.name, sets: item.targetSets, reps: item.targetReps })),
  );
  const [editing, setEditing] = useState(false);
  const hasPick = pickedItems.length > 0;
  const voiceOnPath = hasPick ? demoVoicePath(pickedItems, { voice: "on" }) : DEMO_VOICE_ON_PATH;
  const voiceOffPath = hasPick ? demoVoicePath(pickedItems, { voice: "off" }) : DEMO_VOICE_OFF_PATH;
  const voiceQuickPath = hasPick ? demoVoicePath(pickedItems, { voice: "on", quick: true }) : DEMO_VOICE_QUICK_PATH;

  /** 바꾼 운동을 이 브라우저의 데모 숙제로 저장한다. 다 빼면 기본 숙제로 돌아간다. */
  function savePickedItems(next: DemoPickItem[]) {
    if (next.length === 0) {
      resetDemoLoopPlan();
      return;
    }
    const current = loop.plan;
    saveDemoPlan({
      homeworkId: current?.homeworkId ?? "demo-flow-pick",
      token: current?.token ?? DEMO_HOMEWORK_TOKEN,
      why: current?.why ?? "",
      createdAt: current?.createdAt ?? new Date().toISOString(),
      memberName: current?.memberName ?? memberName,
      items: next.map((item) => ({
        exerciseId: current?.items.find((prev) => prev.name === item.name)?.exerciseId ?? "",
        name: item.name,
        targetSets: item.sets,
        targetReps: item.reps,
        frequencyKind: current?.items.find((prev) => prev.name === item.name)?.frequencyKind ?? "daily",
      })),
    });
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <span className="inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#92400E]">
          데모 모드 · 실제 데이터 저장 안 됨
        </span>
        <h1 className="text-2xl font-bold text-ink md:text-3xl">회원 입장에서 체험해 보기</h1>
        <p className="text-sm text-[var(--ui-text-secondary)]">
          원장이 숙제를 보내면 회원 휴대폰에서 어떻게 보이는지, 순서대로 눌러 보세요.
        </p>
      </header>

      {/* 음성 코칭만 바로 보여 줄 때 쓰는 칸 */}
      <section
        aria-labelledby="voice-demo-title"
        className="rounded-[var(--ui-radius-md)] border-2 border-ink bg-white p-4 md:p-5"
      >
        <h2 id="voice-demo-title" className="flex items-center gap-2 text-base font-bold text-ink md:text-lg">
          <Volume2 className="size-5" aria-hidden />
          음성 코칭 바로 체험하기
        </h2>
        <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
          같은 운동을 음성 켬과 음성 끔으로 각각 해 볼 수 있어요. 끝나면 3문항 설문과 기록(CSV)이 나와요.
        </p>

        <div className="mt-3 rounded-xl bg-subtle px-3 py-2" data-testid="demo-voice-current">
          <p className="text-xs font-bold text-ink">
            {pickedItems.length > 0 ? "바꾼 운동으로 해요" : "기본 숙제로 해요"}
          </p>
          <ul className="mt-0.5 space-y-0.5 text-xs text-ink-secondary">
            {(pickedItems.length > 0 ? pickedItems : DEMO_VOICE_QUICK_CHOICES).map((item) => (
              <li key={item.name}>
                {item.name} · {item.sets}세트 × {item.reps}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <ActionLink href={voiceOnPath} primary>
            <Volume2 className="size-4" aria-hidden />
            음성 켜고 운동하기
          </ActionLink>
          <ActionLink href={voiceOffPath}>
            <VolumeX className="size-4" aria-hidden />
            음성 끄고 운동하기
          </ActionLink>
        </div>
        <p className="mt-2 text-xs text-[var(--ui-text-secondary)]">
          휴대폰 소리를 켜 두세요. 화면을 처음 누를 때 소리가 준비돼요. 음성 켬과 끔은 늘 같은 운동으로 돌아가요.{" "}
          <Link href={voiceQuickPath} className="font-bold text-ink underline">
            빠른 시연(3회·휴식 5초)
          </Link>
        </p>
        {pickedItems.length > 0 ? (
          <p className="mt-1 text-[11px] text-ink-tertiary">바꾼 운동으로 한 기록은 기본 숙제 실험 기록과 따로 저장돼요.</p>
        ) : null}

        <div className="mt-4 border-t border-[var(--ui-border)] pt-3">
          {editing ? (
            <>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-ink">운동 바꾸기</p>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-9 rounded-lg px-3 text-[13px] font-bold text-ink-secondary"
                >
                  다 바꿨어요
                </button>
              </div>
              <DemoVoiceExercisePicker items={pickedItems} onChange={savePickedItems} />
            </>
          ) : (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink bg-white text-sm font-bold text-ink active:scale-[0.98]"
            >
              <Pencil className="size-4" aria-hidden />
              운동 바꾸기
            </button>
          )}
          {pickedItems.length > 0 ? (
            <button
              type="button"
              onClick={() => resetDemoLoopPlan()}
              className="mt-2 min-h-11 w-full rounded-xl bg-subtle text-[13px] font-bold text-ink-secondary"
            >
              기본 숙제로 되돌리기
            </button>
          ) : null}
        </div>
      </section>

      {/* 운동 데이터 설계: 근육 태그 + 템포 3티어 */}
      <section
        aria-labelledby="exercise-meta-title"
        className="rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-subtle p-4 md:p-5"
        data-testid="demo-exercise-meta"
      >
        <h2 id="exercise-meta-title" className="text-base font-bold text-ink md:text-lg">
          오픈소스 표준 운동 DB 기반 설계
        </h2>
        <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
          동작마다 주동근·협동근 태그와 템포(1회당 초)를 붙여 두었어요. 공개 운동 DB(free-exercise-db)를 바탕으로 했고,
          음성 코치는 이 템포대로 숫자를 세요.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {DEMO_TOKEN_EXERCISES.map((name) => (
            <ExerciseMetaCard key={name} name={name} />
          ))}
        </div>
        <p className="mt-4 text-xs font-bold text-ink">템포 3티어</p>
        <div className="mt-2">
          <TempoTierLegend />
        </div>
      </section>

      <ol className="space-y-3" aria-label="숙제가 전달되는 흐름">
        <StepCard step={1} title="원장이 숙제를 만들어요" icon={<UserRound className="size-5" />}>
          <p>수업이 끝나면 원장 화면에서 오늘 할 동작과 &lsquo;왜 하는지&rsquo; 한 줄을 골라 숙제를 만들어요.</p>
          <ActionLink href="/demo">원장 화면에서 숙제 만들기</ActionLink>
        </StepCard>

        <StepCard step={2} title="회원에게 숙제는 이렇게 전달됩니다" icon={<MessageCircle className="size-5" />}>
          <p>회원은 앱 설치나 로그인 없이, 카카오톡 링크 하나로 숙제를 받아요.</p>
          <KakaoPreview memberName={memberName} why={why} />
          {loop.plan ? (
            <p className="text-xs">원장 화면에서 방금 만든 숙제 내용이 반영됐어요.</p>
          ) : null}
        </StepCard>

        <StepCard step={3} title="회원이 링크를 열고 운동해요" icon={<Smartphone className="size-5" />}>
          <p>
            동작 영상을 보고 &lsquo;시작하기&rsquo;를 누르면 음성이 횟수를 세어 줘요. 소리 없이 직접 넘길 수도 있어요.
          </p>
          <ActionLink href={DEMO_MEMBER_HOMEWORK_PATH} primary>
            회원 화면 열어 보기
          </ActionLink>
        </StepCard>

        <StepCard step={4} title="운동이 끝나면 체크와 설문" icon={<ClipboardCheck className="size-5" />}>
          <p>
            회원은 &lsquo;했음 · 힘들었음 · 아팠음&rsquo;을 고르고 한 줄을 남겨요. 음성 코칭 시험 모드에서는 3문항(1~5점)
            설문도 이어서 나와요.
          </p>
        </StepCard>

        <StepCard step={5} title="원장 화면에서 확인해요" icon={<UserRound className="size-5" />}>
          <p>
            회원이 남긴 기록은 원장 화면의 &lsquo;검토 대기&rsquo;에 먼저 보여요. 같은 휴대폰에서 체험하면 바로 이어져요.
          </p>
          <ActionLink href="/demo">원장 화면에서 확인하기</ActionLink>
        </StepCard>
      </ol>
    </div>
  );
}
