/**
 * 회원 프로필 색 (Figma 파스텔 6색). 파란색은 쓰지 않는다 — 파란색은 화면당 버튼 하나 전용.
 * 아직 회원별 색을 저장하는 컬럼이 없으므로, 회원 id 로 항상 같은 색을 고른다(화면 전용 계산).
 */
export const AVATAR_PALETTE = [
  { name: "coral", bg: "#FAD4C8", fg: "#7A2E1A" },
  { name: "peach", bg: "#FCE3C4", fg: "#7A4310" },
  { name: "yellow", bg: "#F5EAB4", fg: "#6B5A0E" },
  { name: "sage", bg: "#D8E6CC", fg: "#3F5530" },
  { name: "mint", bg: "#C9EBDF", fg: "#1F5A47" },
  { name: "pink", bg: "#F8D3DE", fg: "#7A2440" },
] as const;

export type AvatarTone = (typeof AVATAR_PALETTE)[number];

export function avatarTone(seed: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

/** 이름 첫 글자 (성 제외: '김민지' → '민') — Figma 아바타 규칙 */
export function avatarInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const chars = Array.from(trimmed);
  const isHangulName = /^[가-힣]{3,4}$/.test(trimmed);
  return isHangulName ? chars[1] : chars[0].toUpperCase();
}

/** 칸이 좁은 곳(달력 칩)용 짧은 이름: '김민지' → '민지', 그 외는 그대로 */
export function shortMemberName(name: string): string {
  const trimmed = name.trim();
  return /^[가-힣]{3,4}$/.test(trimmed) ? trimmed.slice(1) : trimmed;
}
