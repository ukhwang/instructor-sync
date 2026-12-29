import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { OPERATOR } from "@/lib/legal";

export const metadata: Metadata = { title: "개인정보 처리방침 — 운동숙제" };

const sections: LegalSection[] = [
  {
    title: "1. 누가 관리하나요",
    body: [
      "회원의 이름·연락처·운동 기록은 회원이 다니는 센터(원장)가 수집하고 관리합니다.",
      "운동숙제는 센터의 부탁을 받아 그 기록을 보관하고 보여 주는 일을 맡습니다.",
      "원장의 계정 정보는 운동숙제가 직접 수집하고 관리합니다.",
    ],
  },
  {
    title: "2. 무엇을 모으나요",
    body: [
      "원장: 이메일, 이름, 비밀번호(암호화 저장), 결제 내역",
      "회원: 이름, 휴대폰 번호, 수업·숙제 기록",
      "회원 건강정보: 통증 부위와 정도, 저림 여부, 몸 상태, 운동 중 남긴 메모",
    ],
  },
  {
    title: "3. 왜 쓰나요",
    body: [
      "숙제를 보내고 회원 본인이 맞는지 확인합니다.",
      "원장이 다음 수업을 준비하고 운동 강도를 조절합니다.",
      "광고에 쓰거나 다른 회사에 팔지 않습니다.",
    ],
  },
  {
    title: "4. 언제까지 보관하나요",
    body: [
      "원장이 회원을 삭제하거나 탈퇴하면 관련 기록을 삭제합니다.",
      "결제 기록처럼 법으로 보관 기간이 정해진 정보는 그 기간 동안 따로 보관합니다.",
    ],
  },
  {
    title: "5. 어디에 보관하나요",
    body: [
      "데이터베이스와 로그인: Supabase",
      "웹 서비스 운영: Vercel",
      "현재 데이터베이스는 호주(시드니)에 있습니다. 저장 위치가 바뀌면 이 문서에 알립니다.",
    ],
  },
  {
    title: "6. 동의를 거부할 수 있나요",
    body: [
      "네, 거부할 수 있습니다.",
      "거부하면 운동숙제 링크로 기록을 남길 수 없습니다. 숙제는 원장에게 직접 안내받을 수 있습니다.",
    ],
  },
  {
    title: "7. 내 정보를 보거나 지우고 싶어요",
    body: [
      "회원은 다니는 센터의 원장에게 열람·수정·삭제·동의 철회를 요청할 수 있습니다.",
      OPERATOR.email ? `운동숙제에 직접 문의: ${OPERATOR.email}` : "운동숙제 문의처는 공개 전에 이 자리에 적습니다.",
    ],
  },
  {
    title: "8. 만 14세 미만",
    body: ["만 14세 미만 회원은 보호자의 동의를 받은 뒤에만 이용할 수 있습니다."],
  },
];

export default function PrivacyPage() {
  return <LegalPage title="개인정보 처리방침" sections={sections} />;
}
