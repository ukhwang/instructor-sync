/**
 * 전역 HTTP 보안 응답 헤더 및 토큰 라우트 전용 헤더 정의.
 *
 * - CSP는 초기 운영 호환성 확인을 위해 Report-Only 모드로 배포한다.
 * - 회원/리포트 비밀 링크(/h/*, /report/*)는 URL 자체가 인증 토큰이므로
 *   외부 이미지/링크 요청 시 Referer로 토큰이 새지 않게 Referrer-Policy: no-referrer 를 강제한다.
 */

export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

export function buildContentSecurityPolicyReportOnly(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://vercel.live https://js.tosspayments.com",
    "style-src 'self' 'unsafe-inline' https://vercel.live",
    "img-src 'self' data: blob: https://raw.githubusercontent.com https://vercel.live https://vercel.com",
    "media-src 'self' blob: https://raw.githubusercontent.com",
    "font-src 'self' data: https://vercel.live https://assets.vercel.com",
    "connect-src 'self' https://*.tosspayments.com https://*.supabase.co wss://*.supabase.co https://vercel.live wss://ws-us3.pusher.com",
    "frame-src 'self' https://*.tosspayments.com https://vercel.live",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export const GLOBAL_SECURITY_HEADERS: SecurityHeaderEntry[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: buildContentSecurityPolicyReportOnly(),
  },
];

export const TOKEN_ROUTE_SECURITY_HEADERS: SecurityHeaderEntry[] = [
  { key: "Referrer-Policy", value: "no-referrer" },
];
