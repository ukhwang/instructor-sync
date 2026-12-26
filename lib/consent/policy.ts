/**
 * 회원 건강정보 수집·이용 동의서 문구. 화면·/privacy 페이지가 이 파일 하나를 읽는다.
 *
 * ⚠️ 초안: 법률 전문가 검토 전 문구다. 검토를 마치면 문구를 고치고
 *   1) CONSENT_POLICY_VERSION 을 새 값으로 바꾸고 (→ 기존 회원은 자동으로 다시 동의를 받는다)
 *   2) POLICY_IS_DRAFT 를 false 로 바꾼다.
 */

export const CONSENT_POLICY_VERSION = "2026-12-draft-1";
export const POLICY_IS_DRAFT = true;

export const CONSENT_TITLE = "건강정보 수집·이용 동의";

/** 한눈에 보는 요약 (동의 화면 상단) */
export const CONSENT_SUMMARY =
  "운동 후 느낌과 통증, 남기신 메모를 담당 선생님이 확인해 다음 수업을 준비하는 데 씁니다.";

export interface ConsentItem {
  heading: string;
  body: string;
}

export const CONSENT_ITEMS: readonly ConsentItem[] = [
  {
    heading: "무엇을 모으나요",
    body: "운동 후 느낌(좋음·버거움·아픔), 불편한 부위, 불편함 정도(0~10점), 직접 남기신 메모, 운동 수행 여부입니다. 음성으로 말하면 기기에서 글자로 바뀐 내용만 저장되고, 목소리 녹음은 저장하지 않습니다.",
  },
  {
    heading: "어디에 쓰나요",
    body: "담당 선생님이 숙제 수행과 불편함을 확인해 다음 수업을 준비하고 운동을 조정하는 데 씁니다. 10회차 등 기록 리포트를 만들 때도 쓰입니다. 광고나 다른 목적에는 쓰지 않습니다.",
  },
  {
    heading: "누가 보나요",
    body: "회원님을 담당하는 선생님(센터)만 봅니다. 서비스 운영에 필요한 범위에서 클라우드 서버(해외 서버 포함)에 저장·처리됩니다.",
  },
  {
    heading: "얼마나 보관하나요",
    body: "동의를 철회하시거나 센터 이용이 끝나면 지체 없이 파기합니다. 법령상 보관해야 하는 경우는 그 기간 동안만 보관합니다.",
  },
  {
    heading: "동의하지 않으면요",
    body: "동의하지 않으셔도 운동 안내는 그대로 이용하실 수 있습니다. 다만 느낌·통증·메모가 선생님께 전달되지 않아요. 이 정보는 민감정보(건강정보)라서 별도로 동의를 받습니다.",
  },
  {
    heading: "철회하고 싶으면요",
    body: "이 화면 아래의 ‘동의 철회’를 누르시거나 담당 선생님께 말씀해 주세요. 이미 남긴 기록의 삭제도 선생님께 요청하실 수 있습니다.",
  },
] as const;

export const CONSENT_CHECKBOX_LABEL = "건강정보(통증·느낌·메모) 수집·이용에 동의합니다 (필수)";
export const CONSENT_AGREE_BUTTON = "동의하고 시작";
export const CONSENT_DECLINE_BUTTON = "동의하지 않고 운동만 보기";

export const CONSENT_DISCLAIMER =
  "이 서비스는 의료 진단이나 치료가 아닙니다. 운동 중 통증이 심하거나 어지러우면 즉시 멈추고 전문가와 상담하세요. 기록은 실시간으로 확인되지 않을 수 있어 응급 상황에는 사용하지 마세요.";
