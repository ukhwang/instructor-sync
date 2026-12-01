import { avatarInitial, avatarTone } from "@/lib/avatar-color";

const SIZES = {
  sm: "size-8 text-[13px]",
  md: "size-11 text-base",
  lg: "size-14 text-xl",
  xl: "size-[72px] text-2xl",
} as const;

export function MemberAvatar({
  id,
  name,
  size = "md",
  muted = false,
}: {
  id: string;
  name: string;
  size?: keyof typeof SIZES;
  muted?: boolean;
}) {
  const tone = avatarTone(id);
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${SIZES[size]} ${muted ? "opacity-50" : ""}`}
      style={{ backgroundColor: tone.bg, color: tone.fg }}
    >
      {avatarInitial(name)}
    </span>
  );
}
