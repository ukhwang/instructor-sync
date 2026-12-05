import { CHEKI_BRAND, chekiBadge } from "@/lib/cheki/brand";
import { cn } from "@/lib/utils";

export interface ChekiMarkProps {
  /** 뱃지 한 변(px). 도트가 1px 로 그려지므로 34 이상을 쓴다 */
  size?: number;
  /** 화면 낭독기용 이름. 없으면 장식용으로 숨긴다 */
  label?: string;
  className?: string;
}

/** A안 브랜드 심볼 — 코발트 스쿼클 뱃지 안의 도트 체키 풀바디 */
export function ChekiMark({ size = 36, label, className }: ChekiMarkProps) {
  const badge = chekiBadge(size);
  return (
    <svg
      viewBox={`0 0 ${badge.size} ${badge.size}`}
      width={badge.size}
      height={badge.size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      className={cn("block shrink-0", className)}
    >
      <rect width={badge.size} height={badge.size} rx={badge.radius} ry={badge.radius} fill={CHEKI_BRAND.cobalt} />
      <g shapeRendering="crispEdges">
        {badge.paths.map((path) => (
          <path key={path.color} d={path.d} fill={path.color} />
        ))}
      </g>
    </svg>
  );
}

export interface ChekiLogoProps {
  size?: number;
  /** 워드마크 타이포 (기본 text-xl) */
  wordmarkClassName?: string;
  className?: string;
}

/** 심볼 + `운동숙제` 워드마크 */
export function ChekiLogo({ size = 36, wordmarkClassName = "text-xl", className }: ChekiLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <ChekiMark size={size} />
      <span className={cn("font-bold leading-none tracking-tight text-ink", wordmarkClassName)}>운동숙제</span>
    </span>
  );
}
