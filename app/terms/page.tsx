import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "이용약관 — 운동숙제" };

const sections: LegalSection[] = [
  {
    title: "1. 서비스",
    body: [
      "운동숙제는 원장이 회원에게 운동 숙제를 보내고 기록을 받아 보는 서비스입니다.",
      "의료 행위나 진단·치료를 대신하지 않습니다. 통증이 심하거나 저리면 운동을 멈추고 의료기관에 문의해야 합니다.",
    ],
  },
  {
    title: "2. 원장의 책임",
    body: [
      "원장은 회원에게 맞는 운동과 강도를 직접 정하고 확인합니다.",
      "원장은 회원 정보를 등록하기 전에 필요한 안내와 동의를 받습니다.",
      "계정과 회원 링크를 다른 사람과 함께 쓰지 않습니다.",
    ],
  },
  {
    title: "3. 요금과 체험",
    body: [
      "처음 4주는 무료로 체험합니다. 체험이 끝나도 자동으로 결제되지 않습니다.",
      "이용 기간이 끝나면 기존 기록은 계속 볼 수 있고, 새 숙제와 새 회원 등록만 멈춥니다.",
      "요금은 결제 전에 화면에 표시합니다.",
    ],
  },
  {
    title: "4. 해지와 환불",
    body: [
      "정기결제는 언제든 해지할 수 있고, 이미 결제한 기간이 끝날 때까지 쓸 수 있습니다.",
      "환불은 관련 법령과 남은 이용 기간에 따라 처리합니다.",
    ],
  },
  {
    title: "5. 서비스 변경과 중단",
    body: [
      "점검이나 장애로 서비스가 잠시 멈출 수 있습니다.",
      "서비스를 끝낼 때는 미리 알리고 기록을 내려받을 시간을 드립니다.",
    ],
  },
];

export default function TermsPage() {
  return <LegalPage title="이용약관" sections={sections} />;
}
