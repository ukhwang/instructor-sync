"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";

import { MemberHomeworkClient, type MemberHomeworkClientProps } from "@/components/homework/MemberHomeworkClient";
import {
  BuddyIntroScreen,
  ExternalBrowserScreen,
  PhoneCheckScreen,
  SoundCheckScreen,
  isKakaoInAppBrowser,
} from "@/components/member/EntryScreens";
import { useDeviceFlag } from "@/components/member/useDeviceFlag";
import { ConsentScreen } from "@/components/consent/ConsentScreen";
import { useConsent } from "@/components/consent/useConsent";
import { logSetAction, submitFeedbackAction } from "@/app/actions/homework";
import { submitSurveyAction } from "@/app/actions/loop";
import type { MemberLinkProgress } from "@/lib/member-link-schemas";
import type { MemberLoop } from "@/lib/loop-types";
import { PAGE_TRANSITION } from "@/lib/motion";
import { readVoiceExperimentConfig } from "@/lib/voice-coach/voice-log";
import { withoutDemoPick } from "@/lib/demo-pick";

/* ────────────────────────────────────────────────────────────
 * 회원 링크 진입 흐름 (Figma 0 → 1-1 → 1-2 → 1-5 → 2~8)
 *  0   카카오톡 안에서 열었으면 외부 브라우저 안내 (이번 방문에 한 번)
 *  1-1 휴대폰 뒷자리 확인 (서버가 확인을 요구할 때만)
 *  1-1b 건강정보 수집·이용 동의 (이 회원이 현재 동의서 버전에 동의하지 않았을 때만)
 *  1-2 버디 인사 (이 기기에서 이 회원 처음일 때)
 *  1-5 소리 확인 (이 기기에서 처음일 때)
 *  2~  오늘 운동 → 운동 → 기록 → 완료 (MemberHomeworkClient)
 * ──────────────────────────────────────────────────────────── */

type Gate = {
  kind: "phone_check";
  token: string;
  memberName: string;
};

type Open = {
  kind: "open";
  homework: MemberHomeworkClientProps["homework"];
  member: MemberHomeworkClientProps["member"];
  progress: MemberLinkProgress | null;
  loop?: MemberLoop | null;
  demo?: boolean;
  /** 서버가 확인한, 이 회원의 현재 동의서 버전 동의 여부 (체험 링크는 true) */
  consentAgreed: boolean;
};

export type MemberHomeworkContainerProps = Gate | Open;

const noopSubscribe = () => () => {};

function useIsKakaoInApp(): boolean {
  return useSyncExternalStore(noopSubscribe, () => isKakaoInAppBrowser(navigator.userAgent), () => false);
}

function useLocationSearch(): string {
  return useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
}

/**
 * 음성 코칭 시험 모드(?exp=1&voice=on|off)일 때만 맨 위에 보이는 안내 줄.
 * 지금 음성이 켜졌는지 꺼졌는지 보여 주고, 반대 모드로 바로 바꿀 수 있게 한다.
 * 일반 회원 링크(시험 파라미터 없음)에는 그리지 않는다.
 */
function VoiceExperimentBanner({ search }: { search: string }) {
  const config = readVoiceExperimentConfig(search, "");
  if (!config.enabled) return null;
  const params = new URLSearchParams(search);
  const other = config.voice === "off" ? "on" : "off";
  params.set("voice", other);
  if (!params.has("exp")) params.set("exp", "1");
  return (
    <div
      className="mx-auto flex w-full max-w-md items-center gap-2 border-b border-[#E8EAED] bg-[#FEF3C7] px-4 py-2 text-[13px] font-semibold text-[#92400E]"
      role="status"
    >
      <span className="min-w-0 flex-1">
        시험 모드 · 음성 {config.voice === "off" ? "끔" : "켬"}
        <span className="block text-[12px] font-medium">&lsquo;시작하기&rsquo;를 누르면 운동이 시작돼요</span>
      </span>
      <a
        href={`?${params.toString()}`}
        className="flex min-h-10 shrink-0 items-center rounded-xl bg-white px-3 text-[13px] font-bold text-[#111111]"
      >
        음성 {other === "off" ? "끄기" : "켜기"}로 바꾸기
      </a>
    </div>
  );
}

/**
 * 체험 모드에서 원장이 고른 운동(?pick=…)으로 열렸을 때만 보이는 안내 줄.
 * 기본 데모 숙제(실험 링크와 같은 운동)로 돌아가는 링크를 함께 둔다.
 */
function DemoPickBanner({ search, homework }: { search: string; homework: MemberHomeworkClientProps["homework"] }) {
  if (!homework.id.startsWith("demo-hw-pick-")) return null;
  const names = (homework.items ?? []).map((item) => (item.exerciseName ?? item.name ?? "운동").replace(/\s*\([^)]*\)\s*$/, "")).join(" · ");
  return (
    <div
      className="mx-auto flex w-full max-w-md items-center gap-2 border-b border-[#E8EAED] bg-[#E0F2FE] px-4 py-2 text-[13px] font-semibold text-[#075985]"
      role="status"
      data-testid="demo-pick-banner"
    >
      <span className="min-w-0 flex-1">
        원장이 고른 운동으로 체험 중
        <span className="block truncate text-[12px] font-medium">{names}</span>
      </span>
      <a
        href={withoutDemoPick(search)}
        className="flex min-h-10 shrink-0 items-center rounded-xl bg-white px-3 text-[13px] font-bold text-[#111111]"
      >
        기본 숙제로 돌아가기
      </a>
    </div>
  );
}

export function MemberHomeworkContainer(props: MemberHomeworkContainerProps) {
  const search = useLocationSearch();
  const memberName = props.kind === "open" ? props.member.name : props.memberName;

  const inKakao = useIsKakaoInApp();
  const [stayedInKakao, markStayedInKakao] = useDeviceFlag("hw-stay-in-kakao", "session");
  const [introSeen, markIntroSeen] = useDeviceFlag("hw-intro-v1");
  const [soundOk, markSoundOk] = useDeviceFlag("hw-sound-ok");
  const [audioCtx, setAudioCtx] = useState<AudioContext | null>(null);
  const consent = useConsent({
    token: props.kind === "open" ? props.homework.token : props.token,
    serverAgreed: props.kind === "open" ? props.consentAgreed : null,
  });
  const isDemo = props.kind === "open" && Boolean(props.demo);

  // 처음 그린 시점의 단계 수를 고정해 점(●)이 중간에 바뀌지 않게 한다.
  const [initialGate] = useState(props.kind === "phone_check");
  const computedSteps = useMemo(() => {
    const steps: Array<"phone" | "consent" | "intro" | "sound"> = [];
    if (initialGate) steps.push("phone");
    // 숙제를 열기 전(휴대폰 확인)에는 아직 모르므로 "필요하다"고 보고 점을 센다.
    if (!consent.known || consent.needsConsent) steps.push("consent");
    if (introSeen === false) steps.push("intro");
    if (soundOk === false) steps.push("sound");
    return steps;
  }, [initialGate, introSeen, soundOk, consent.known, consent.needsConsent]);
  // 저장소를 처음 읽은 순간의 단계 목록을 고정한다 (진행하면서 줄어들지 않게).
  const [frozenSteps, setFrozenSteps] = useState<Array<"phone" | "consent" | "intro" | "sound"> | null>(null);
  if (frozenSteps === null && introSeen !== null && soundOk !== null) {
    setFrozenSteps(computedSteps);
  }
  const onboarding = frozenSteps ?? computedSteps;
  const stepNumber = (step: "phone" | "consent" | "intro" | "sound") => Math.max(1, onboarding.indexOf(step) + 1);

  // 브라우저 저장소를 읽기 전(서버 렌더)에는 흰 화면 한 장만 그린다.
  const ready = introSeen !== null && soundOk !== null && stayedInKakao !== null;

  let screen: { key: string; node: React.ReactNode };
  if (!ready) {
    screen = { key: "blank", node: <main className="min-h-dvh bg-white" aria-busy="true" /> };
  } else if (inKakao && !stayedInKakao) {
    screen = { key: "external", node: <ExternalBrowserScreen onStayHere={markStayedInKakao} /> };
  } else if (props.kind === "phone_check") {
    screen = {
      key: "phone",
      node: (
        <PhoneCheckScreen
          token={props.token}
          memberName={props.memberName}
          step={stepNumber("phone")}
          totalSteps={onboarding.length}
        />
      ),
    };
  } else if (consent.needsConsent) {
    screen = {
      key: "consent",
      node: (
        <ConsentScreen
          step={stepNumber("consent")}
          totalSteps={onboarding.length}
          error={consent.error}
          pending={consent.pending}
          onAgree={consent.agree}
          onDecline={consent.decline}
        />
      ),
    };
  } else if (!introSeen) {
    screen = {
      key: "intro",
      node: (
        <BuddyIntroScreen
          memberName={memberName}
          step={stepNumber("intro")}
          totalSteps={onboarding.length}
          onNext={markIntroSeen}
        />
      ),
    };
  } else if (!soundOk) {
    screen = {
      key: "sound",
      node: (
        <SoundCheckScreen
          step={stepNumber("sound")}
          totalSteps={onboarding.length}
          onHeard={(ctx) => {
            setAudioCtx(ctx);
            markSoundOk();
          }}
        />
      ),
    };
  } else {
    screen = {
      key: "main",
      node: (
        <MemberHomeworkClient
          homework={props.homework}
          member={props.member}
          progress={props.progress}
          loop={props.loop ?? null}
          demo={props.demo ?? false}
          initialAudioCtx={audioCtx}
          onLogSet={logSetAction}
          onSubmitFeedback={submitFeedbackAction}
          onSubmitSurvey={submitSurveyAction}
          recordingEnabled={consent.agreed}
          onRequestConsent={consent.reopen}
        />
      ),
    };
  }

  return (
    <>
      {/* 운동 도중 동의 화면이 다시 열리면 아래 화면은 조작·읽기에서 제외한다 (운동 상태는 그대로 둔다) */}
      <div inert={consent.overlayOpen}>
      <VoiceExperimentBanner search={search} />
      {props.kind === "open" && props.demo ? <DemoPickBanner search={search} homework={props.homework} /> : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={screen.key}
          // 투명도만 바꾼다: transform 이 남으면 안쪽 fixed 화면(음성 코치·시트)의 기준이 바뀐다.
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={PAGE_TRANSITION}
        >
          {screen.node}
        </motion.div>
      </AnimatePresence>
      {screen.key === "main" && consent.agreed && !isDemo ? (
        <div className="mx-auto flex w-full max-w-md justify-center pb-6">
          <button
            type="button"
            onClick={consent.withdraw}
            className="min-h-12 px-4 text-[14px] font-medium text-[#9CA3AF] underline"
          >
            건강정보 동의 철회
          </button>
        </div>
      ) : null}
      </div>
      {consent.overlayOpen ? (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-white">
          <ConsentScreen
            error={consent.error}
            pending={consent.pending}
            onAgree={consent.agree}
            onDecline={consent.decline}
          />
        </div>
      ) : null}
    </>
  );
}
