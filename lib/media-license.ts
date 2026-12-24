/**
 * 서비스 화면에 띄울 수 있는 동작 이미지·영상인지 판정한다.
 *
 * 외부 GitHub 저장소의 운동 GIF·사진은 권리자가 따로 있거나 출처가 확인되지 않아
 * 상업 서비스에 쓰지 않는다. (hasaneyldrm/exercises-dataset 의 GIF 권리자는 Gym visual 이다)
 * 데이터 파일의 주소는 출처 기록으로 남겨 두고, 화면에 내보내기 직전에 여기서 거른다.
 */
const BLOCKED_HOSTS = new Set(["raw.githubusercontent.com", "github.com", "cdn.jsdelivr.net"]);

export function usableMediaUrl(url: string | null | undefined): string | null {
  const value = url?.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || BLOCKED_HOSTS.has(parsed.hostname)) return null;
    return value;
  } catch {
    return null;
  }
}
