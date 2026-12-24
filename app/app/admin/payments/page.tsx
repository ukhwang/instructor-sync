import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPayments } from "@/components/billing/AdminPayments";
import { getAdminPayments } from "@/lib/billing/server";

export const metadata: Metadata = { title: "결제 관리 — 운동숙제", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const payments = await getAdminPayments();
  if (!payments) notFound();
  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight">결제 관리</h1>
      <AdminPayments payments={payments} />
    </div>
  );
}
