"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { subscriptionSchema, type Subscription } from "@/lib/billing/types";

/** undefined: 불러오는 중 · null: 구독 정보 없음(결제 기능 적용 전) */
export function useMySubscription(): Subscription | null | undefined {
  const { data } = useQuery({
    queryKey: ["billing", "subscription"],
    queryFn: async (): Promise<Subscription | null> => {
      try {
        const { data: row, error } = await createClient().rpc("get_my_subscription");
        const parsed = subscriptionSchema.safeParse(row);
        return !error && parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    staleTime: 30_000,
  });
  return data;
}
