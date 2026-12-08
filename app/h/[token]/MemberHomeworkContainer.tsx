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
import { logSetAction, submitFeedbackAction } from "@/app/actions/homework";
import { submitSurveyAction } from "@/app/actions/loop";
import type { MemberLinkProgress } from "@/lib/member-link-schemas";
import type { MemberLoop } from "@/lib/loop-types";
import { PAGE_TRANSITION } from "@/lib/motion";

/* ────────────────────────────────────────────────────────────
 * 회원 링크 진입 흐름 (Figma 0 → 1-1 → 1-2 → 1-5 → 2~8)
 *  0   카카오톡 안에서 열었으면 외부 브라우저 안내 (이번 방문에 한 번)
 *  1-1 휴대폰 뒷자리 확인 (서버가 확인을 요구할 때만)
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
};

export type MemberHomeworkContainerProps = Gate | Open;

const noopSubscribe = () => () => {};

function useIsKakaoInApp(): boolean {
  return useSyncExternalStore(noopSubscribe, () => isKakaoInAppBrowser(navigator.userAgent), () => false);
}

export function MemberHomeworkContainer(props: MemberHomeworkContainerProps) {
  const memberName = props.kind === "open" ? props.member.name : props.memberName;

  const inKakao = useIsKakaoInApp();
  const [stayedInKakao, markStayedInKakao] = useDeviceFlag("hw-stay-in-kakao", "session");
  const [introSeen, markIntroSeen] = useDeviceFlag("hw-intro-v1");
  const [soundOk, markSoundOk] = useDeviceFlag("hw-sound-ok");
  const [audioCtx, setAudioCtx] = useState<AudioContext | null>(null);

  // 처음 그린 시점의 단계 수를 고정해 점(●)이 중간에 바뀌지 않게 한다.
  const [initialGate] = useState(props.kind === "phone_check");
  const computedSteps = useMemo(() => {
    const steps: Array<"phone" | "intro" | "sound"> = [];
    if (initialGate) steps.push("phone");
    if (introSeen === false) steps.push("intro");
    if (soundOk === false) steps.push("sound");
    return steps;
  }, [initialGate, introSeen, soundOk]);
  // 저장소를 처음 읽은 순간의 단계 목록을 고정한다 (진행하면서 줄어들지 않게).
  const [frozenSteps, setFrozenSteps] = useState<Array<"phone" | "intro" | "sound"> | null>(null);
  if (frozenSteps === null && introSeen !== null && soundOk !== null) {
    setFrozenSteps(computedSteps);
  }
  const onboarding = frozenSteps ?? computedSteps;
  const stepNumber = (step: "phone" | "intro" | "sound") => Math.max(1, onboarding.indexOf(step) + 1);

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
        />
      ),
    };
  }

  return (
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
  );
}
