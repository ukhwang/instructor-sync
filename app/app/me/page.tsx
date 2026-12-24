import Link from "next/link";
import { ChevronRight, Lock, User } from "lucide-react";
import { getMySubscription } from "@/lib/billing/server";
import { getCurrentTrainerProfile } from "@/lib/db-server";
import { SignOutButton } from "@/components/nav/SignOutButton";

export const dynamic = "force-dynamic";

/** D-9 · 내 정보 — 기존 데이터(프로필)만 읽고, 새 저장 기능은 만들지 않는다 */
export default async function TrainerMePage() {
  const [profile, subscription] = await Promise.all([getCurrentTrainerProfile(), getMySubscription()]);
  const name = profile?.name?.trim() || "원장님";

  const rows: { label: string; href: string; hint: string; locked?: boolean }[] = [
    { label: "재등록 상담", href: "/app/renewals", hint: "원장님만 보여요", locked: true },
    { label: "회원 관리", href: "/app/members", hint: "등록 · 수정" },
    { label: "주간 스케줄", href: "/app/schedules", hint: "수업 예약" },
    ...(subscription
      ? [{ label: "요금제", href: "/app/billing", hint: subscription.entitled ? subscription.plan_name : "기간이 끝났어요" }]
      : []),
    ...(subscription?.is_admin ? [{ label: "결제 관리", href: "/app/admin/payments", hint: "운영자만 보여요", locked: true }] : []),
  ];

  return (
    <div className="mx-auto max-w-[560px] space-y-8">
      <h1 className="text-[28px] font-bold tracking-tight">내 정보</h1>

      <section className="flex items-center gap-4">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-subtle text-ink-secondary" aria-hidden>
          <User className="size-7" strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{name.replace(/\s*원장님$/, "")} 원장님</p>
          {profile?.email && <p className="truncate text-sm text-ink-tertiary">{profile.email}</p>}
        </div>
        {profile && (
          <span className="ds-badge ml-auto shrink-0">{subscription?.plan_name ?? (profile.is_pro ? "Pro" : "Free")}</span>
        )}
      </section>

      <ul className="divide-y divide-line border-y border-line">
        {rows.map((row) => (
          <li key={row.href}>
            <Link href={row.href} className="ds-press flex min-h-14 items-center gap-3 px-1">
              <span className="flex-1 text-[15px] font-semibold">{row.label}</span>
              <span className="inline-flex items-center gap-1 text-[13px] text-ink-tertiary">
                {row.locked && <Lock className="size-3.5" aria-hidden />}
                {row.hint}
              </span>
              <ChevronRight className="size-4 text-ink-tertiary" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <SignOutButton />
    </div>
  );
}
