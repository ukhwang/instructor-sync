/**
 * 약관·처리방침·동의 문구의 버전과 운영자 정보.
 * 운영자 정보는 배포 환경변수로 받는다. 비어 있으면 문서 위에 '초안'으로 표시한다.
 * 회원 동의 버전은 DB(member_consent_version)와 같아야 한다.
 */
export const LEGAL_VERSION = "2026-12-25";

export interface OperatorInfo {
  name: string;
  owner: string;
  email: string;
  address: string;
  businessNumber: string;
  mailOrderNumber: string;
}

export const OPERATOR: OperatorInfo = {
  name: process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() ?? "",
  owner: process.env.NEXT_PUBLIC_OPERATOR_OWNER?.trim() ?? "",
  email: process.env.NEXT_PUBLIC_OPERATOR_EMAIL?.trim() ?? "",
  address: process.env.NEXT_PUBLIC_OPERATOR_ADDRESS?.trim() ?? "",
  businessNumber: process.env.NEXT_PUBLIC_OPERATOR_BUSINESS_NUMBER?.trim() ?? "",
  mailOrderNumber: process.env.NEXT_PUBLIC_OPERATOR_MAIL_ORDER_NUMBER?.trim() ?? "",
};

export function isOperatorReady(info: OperatorInfo = OPERATOR): boolean {
  return Boolean(info.name && info.owner && info.email);
}

export function safeAuthMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return "이메일 또는 비밀번호가 맞지 않아요.";
  if (/email not confirmed/i.test(message)) return "가입 확인 메일의 버튼을 먼저 눌러주세요.";
  if (/already registered/i.test(message)) return "이미 가입된 이메일이에요. 로그인해주세요.";
  if (/rate limit|too many|security purposes/i.test(message)) return "잠시 후 다시 시도해주세요.";
  if (/password/i.test(message) && /(least|short|weak|characters)/i.test(message)) return "비밀번호를 8자 이상으로 더 어렵게 만들어주세요.";
  if (/different from the old/i.test(message)) return "전에 쓰던 비밀번호와 다르게 만들어주세요.";
  return "처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}
