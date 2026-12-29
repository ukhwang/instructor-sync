import { NextResponse } from "next/server";
import { getCardBilling } from "@/lib/billing/server";
import { renewDueSubscriptions } from "@/lib/billing/service";
import { isCronAuthorized } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** 하루 한 번(Vercel Cron) 갱신일이 된 카드 구독만 결제한다. 돈이 움직이므로 CRON_SECRET 이 없으면 열지 않는다. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !isCronAuthorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const billing = getCardBilling();
  if (!billing) return NextResponse.json({ ok: true, skipped: "not_configured" });
  try {
    return NextResponse.json({ ok: true, ...(await renewDueSubscriptions(billing.db, billing.toss, 20)) });
  } catch {
    console.error("[billing.renew] failed");
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
