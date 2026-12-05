"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ClipboardCheck,
  Clock,
  LogOut,
  Plus,
  Settings,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useSignOut } from "@/components/nav/useSignOut";
import { ChekiLogo, ChekiMark } from "@/components/cheki/ChekiLogo";

type NavItem = { label: string; href: string; icon: LucideIcon };

/** PC 사이드바 (E-1 ~ E-4) */
const SIDEBAR_ITEMS: NavItem[] = [
  { label: "오늘", href: "/app", icon: Clock },
  { label: "회원", href: "/app/members", icon: Users },
  { label: "스케줄", href: "/app/schedules", icon: CalendarDays },
  { label: "숙제", href: "/app/homework/new", icon: ClipboardCheck },
  { label: "설정", href: "/app/me", icon: Settings },
];

/** 모바일 하단 탭 (D안): 오늘 · 회원 · [+] · 스케줄 · 내 정보 */
const TAB_LEFT: NavItem[] = [
  { label: "오늘", href: "/app", icon: Clock },
  { label: "회원", href: "/app/members", icon: Users },
];
const TAB_RIGHT: NavItem[] = [
  { label: "스케줄", href: "/app/schedules", icon: CalendarDays },
  { label: "내 정보", href: "/app/me", icon: User },
];

function isActivePath(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  if (href === "/app/members") {
    return pathname.startsWith("/app/members") || pathname.startsWith("/app/session") || pathname.startsWith("/app/renewals");
  }
  if (href === "/app/homework/new") return pathname.startsWith("/app/homework");
  return pathname.startsWith(href);
}

/** 숙제 출제는 자체 전체 화면이라 상단 헤더·하단 탭을 숨긴다 */
function hidesChrome(pathname: string) {
  return pathname.startsWith("/app/homework/new");
}

export function TrainerSidebar({ trainerName, studioLabel }: { trainerName: string; studioLabel: string | null }) {
  const pathname = usePathname();
  const { signOut, pending } = useSignOut();

  return (
    <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-line bg-subtle px-4 py-7 lg:flex">
      <Link href="/app" aria-label="운동숙제 홈" className="ds-press flex items-center rounded-xl px-3 py-1">
        <ChekiLogo size={36} />
      </Link>

      <nav aria-label="원장 메뉴" className="mt-9 flex flex-col gap-1">
        {SIDEBAR_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`ds-press flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] ${
                active ? "bg-white font-bold text-ink" : "font-medium text-ink-secondary hover:bg-white/70"
              }`}
            >
              <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center gap-3 px-2">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-white text-ink-secondary" aria-hidden>
          <User className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{trainerName} 원장님</p>
          {studioLabel && <p className="truncate text-xs text-ink-tertiary">{studioLabel}</p>}
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          disabled={pending}
          aria-label="로그아웃"
          className="ds-press inline-flex size-10 items-center justify-center rounded-full text-ink-tertiary hover:bg-white hover:text-ink disabled:opacity-40"
        >
          <LogOut className="size-[18px]" strokeWidth={1.75} />
        </button>
      </div>
    </aside>
  );
}

export function TrainerTabBar() {
  const pathname = usePathname();
  if (hidesChrome(pathname)) return null;

  const renderTab = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`ds-press flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${
          active ? "font-bold text-ink" : "font-medium text-ink-tertiary"
        }`}
      >
        <Icon className="size-6" strokeWidth={active ? 2.25 : 1.6} aria-hidden />
        {item.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="원장 하단 메뉴"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex max-w-[480px] items-center px-2">
        {TAB_LEFT.map(renderTab)}
        <div className="flex flex-1 items-center justify-center">
          <Link
            href="/app/homework/new"
            aria-label="숙제 보내기"
            className="ds-press inline-flex size-12 items-center justify-center rounded-full bg-ink text-white"
          >
            <Plus className="size-6" strokeWidth={2.25} aria-hidden />
          </Link>
        </div>
        {TAB_RIGHT.map(renderTab)}
      </div>
    </nav>
  );
}

export function TrainerMobileHeader() {
  const pathname = usePathname();
  if (hidesChrome(pathname)) return null;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-center border-b border-line bg-white/90 backdrop-blur-md lg:hidden">
      <Link href="/app" aria-label="운동숙제 홈" className="ds-press inline-flex items-center justify-center rounded-xl px-5 py-2.5">
        <ChekiMark size={36} />
      </Link>
    </header>
  );
}

/** 하위 호환: 예전 import 를 쓰는 곳이 있어도 깨지지 않도록 유지 */
export function TrainerNav() {
  return <TrainerTabBar />;
}
