"use client";

import { MemberHomeworkClient, type MemberHomeworkClientProps } from "@/components/homework/MemberHomeworkClient";
import { ConsentGate } from "@/components/consent/ConsentGate";
import { useConsent } from "@/components/consent/useConsent";
import { logSetAction, submitFeedbackAction } from "@/app/actions/homework";

export interface MemberHomeworkContainerProps {
  homework: MemberHomeworkClientProps["homework"];
  member: MemberHomeworkClientProps["member"];
  /** 서버가 확인한, 이 회원의 현재 동의서 버전 동의 여부 */
  initialConsentAgreed: boolean;
}

export function MemberHomeworkContainer({ homework, member, initialConsentAgreed }: MemberHomeworkContainerProps) {
  const consent = useConsent({ token: homework.token, initialAgreed: initialConsentAgreed });

  return (
    <>
      {/* 동의 화면이 열려 있는 동안 아래 화면은 조작·읽기에서 제외한다 (운동 상태는 유지) */}
      <div inert={consent.gateOpen}>
        <MemberHomeworkClient
          homework={homework}
          member={member}
          onLogSet={logSetAction}
          onSubmitFeedback={submitFeedbackAction}
          recordingEnabled={consent.agreed}
          onRequestConsent={consent.reopen}
        />
        {consent.agreed && (
          <div className="mx-auto mt-2 flex w-full max-w-md justify-center pb-4">
            <button
              type="button"
              onClick={consent.withdraw}
              className="min-h-12 px-4 text-base font-medium text-slate-400 underline"
            >
              건강정보 동의 철회
            </button>
          </div>
        )}
      </div>
      <ConsentGate open={consent.gateOpen} error={consent.error} onAgree={consent.agree} onDecline={consent.decline} />
    </>
  );
}
