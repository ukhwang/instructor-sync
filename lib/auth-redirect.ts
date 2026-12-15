/**
 * OAuth 콜백 리다이렉트 대상 및 공개 Origin 검증 유틸리티.
 * - 백슬래시(/\evil.com), 프로토콜 상대 URL(//evil.com), 제어문자 등을 차단해
 *   Open Redirect(CWE-601)를 방어한다.
 */

const DEFAULT_NEXT_PATH = "/app";
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

export function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return DEFAULT_NEXT_PATH;
  }
  if (raw.includes("\\") || CONTROL_CHAR_RE.test(raw)) {
    return DEFAULT_NEXT_PATH;
  }
  try {
    const parsed = new URL(raw, "https://app.local");
    if (parsed.origin !== "https://app.local" || !parsed.pathname.startsWith("/")) {
      return DEFAULT_NEXT_PATH;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return DEFAULT_NEXT_PATH;
  }
}

export function resolvePublicOrigin(options: {
  requestUrl: URL;
  forwardedHost: string | null;
  forwardedProto: string | null;
  nodeEnv?: string;
  appUrl?: string;
}): string {
  if (options.nodeEnv === "development") {
    return options.requestUrl.origin;
  }

  if (options.appUrl) {
    try {
      const parsed = new URL(options.appUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // 유효하지 않은 설정값이면 다음 검증 경로로 폴백한다.
    }
  }

  const host = options.forwardedHost?.trim();
  const proto = (options.forwardedProto ?? "https").trim().toLowerCase();
  if (host && VALID_HOST_RE.test(host) && (proto === "http" || proto === "https")) {
    return `${proto}://${host}`;
  }

  return options.requestUrl.origin;
}
