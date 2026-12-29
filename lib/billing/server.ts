import "server-only";

import { createClient as createServiceClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createTossClient } from "./toss";
import { adminPaymentSchema, planSchema, subscriptionSchema, type AdminPayment, type Plan, type Subscription } from "./types";

/** 카드 결제에 필요한 비밀값이 모두 있을 때만 켜진다. 하나라도 없으면 계좌이체만 보인다. */
export function getCardBilling() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const secretKey = process.env.TOSS_SECRET_KEY?.trim();
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim();
  if (!url || !serviceKey || !secretKey || !clientKey) return null;
  return { db: getServiceDb()!, toss: createTossClient(secretKey), clientKey, isTest: secretKey.startsWith("test_") };
}

export function getServiceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createServiceClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** null: 로그인 전이거나 결제 마이그레이션(20261225020000)이 아직 없는 DB */
export async function getMySubscription(): Promise<Subscription | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_subscription");
    if (error) return null;
    const parsed = subscriptionSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function getPlans(): Promise<Plan[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("plans").select("id,name,member_limit,price_krw,sellable").order("sort_order");
    const parsed = z.array(planSchema).safeParse(data);
    return !error && parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function getAdminPayments(): Promise<AdminPayment[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_payments");
  const parsed = z.object({ success: z.literal(true), payments: z.array(adminPaymentSchema) }).safeParse(data);
  return !error && parsed.success ? parsed.data.payments : null;
}
