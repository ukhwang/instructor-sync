import { kstMinutesOfDay, type HomeworkBadge } from "./schedule-schemas";

/* 서버·클라이언트 공용 표시 상수 ("use client" 모듈 밖에 두어야 Server Component 에서 값으로 쓸 수 있다) */

/* 숙제 상태 표시: 모노톤 + 통증만 빨강. 블록 바탕색은 회원 프로필 색(avatar-color)을 쓴다. */
export const BADGE_META: Record<HomeworkBadge, { label: string; dot: string; block: string; chip: string }> = {
  pain: {
    label: "통증 주의",
    dot: "bg-red-600",
    block: "ring-1 ring-inset ring-red-500 text-ink",
    chip: "bg-red-50 text-red-700",
  },
  done: {
    label: "숙제 완료",
    dot: "bg-ink",
    block: "text-ink",
    chip: "bg-ink text-white",
  },
  in_progress: {
    label: "숙제 진행 중",
    dot: "bg-ink-tertiary",
    block: "text-ink",
    chip: "bg-subtle text-ink",
  },
  none: {
    label: "숙제 없음",
    dot: "bg-line-strong",
    block: "text-ink",
    chip: "bg-subtle text-ink-tertiary",
  },
};

export function formatTime(iso: string): string {
  const minutes = kstMinutesOfDay(iso);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

