"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

import { routeMayShowChecky } from "@/lib/checky/scenes";

// 첫 화면 번들·LCP 에 영향이 없도록 브라우저에서만, 필요한 경로에서만 따로 받아 온다.
const CheckyBuddy = dynamic(() => import("@/components/checky/CheckyBuddy"), { ssr: false, loading: () => null });

/** app/layout.tsx 에 한 줄로 붙이는 체키 배회 레이어 진입점 */
export function CheckyLayer() {
  const pathname = usePathname();
  if (!routeMayShowChecky(pathname)) return null;
  return <CheckyBuddy />;
}
