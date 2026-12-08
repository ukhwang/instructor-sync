import { createClient } from "@/lib/supabase/client";
import { renewalMetricsSchema, type RenewalMetrics } from "./renewal-metrics";

export type RenewalMetricsResult =
  | { ok: true; metrics: RenewalMetrics }
  | { ok: false; reason: string };

/**
 * `get_member_renewal_metrics` (강사 전용, SECURITY DEFINER) 호출.
 * 함수 미적용·권한·네트워크 실패를 모두 같은 모양으로 돌려주고, 응답은 Zod 로 검증한다.
 */
export async function getRenewalMetrics(memberId: string): Promise<RenewalMetricsResult> {
  try {
    const { data, error } = await createClient().rpc("get_member_renewal_metrics", {
      p_member_id: memberId,
    });
    if (error) return { ok: false, reason: error.message || "rpc_failed" };
    if (!data) return { ok: false, reason: "empty_response" };

    const payload = data as { success?: boolean; reason?: string };
    if (payload.success !== true) return { ok: false, reason: payload.reason || "rpc_failed" };

    const parsed = renewalMetricsSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, reason: "invalid_response" };
    return { ok: true, metrics: parsed.data };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}
