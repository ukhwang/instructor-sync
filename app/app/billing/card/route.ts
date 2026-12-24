import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCardBilling, getMySubscription } from "@/lib/billing/server";
import { registerCardAndSubscribe } from "@/lib/billing/service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const querySchema = z.object({ authKey: z.string().min(1).max(300), customerKey: z.uuid(), plan: z.enum(["standard", "pro"]) });

/** 토스 카드 등록창이 돌아오는 주소. authKey 는 한 번만 쓸 수 있고, 본인의 customerKey 일 때만 처리한다. */
export async function GET(request: NextRequest) {
  const back = (result: string) => NextResponse.redirect(new URL(`/app/billing?result=${result}`, request.nextUrl.origin));
  const query = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) return back("card_failed");
  const billing = getCardBilling();
  if (!billing) return back("not_configured");

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const subscription = await getMySubscription();
  if (!data.user || subscription?.customer_key !== query.data.customerKey) return back("card_failed");

  const outcome = await registerCardAndSubscribe(billing.db, billing.toss, {
    trainerId: data.user.id,
    customerKey: query.data.customerKey,
    authKey: query.data.authKey,
    planId: query.data.plan,
  });
  return back(outcome.ok ? "paid" : outcome.reason);
}
