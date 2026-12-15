import { timingSafeEqual } from "node:crypto";

/**
 * Vercel Cron 또는 외부 모니터링 요청의 Bearer 토큰 검증.
 * CRON_SECRET 환경변수가 설정되지 않은 동안에는 하위 호환성을 위해 통과시킨다.
 */
export function isCronAuthorized(
  authHeader: string | null,
  cronSecret: string | undefined,
): boolean {
  const secret = cronSecret?.trim();
  if (!secret) return true;
  if (!authHeader) return false;

  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");
  if (expected.length !== actual.length) return false;

  return timingSafeEqual(expected, actual);
}
