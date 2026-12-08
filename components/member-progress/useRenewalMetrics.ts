"use client";

import { useQuery } from "@tanstack/react-query";

import { getRenewalMetrics, type RenewalMetricsResult } from "@/lib/renewal-metrics-data";

/* 서버 상태(RPC 결과)는 TanStack Query 캐시에만 둔다. Zustand 로 복사하지 않는다. */

export const renewalMetricsKeys = {
  all: ["renewal-metrics"] as const,
  member: (memberId: string) => ["renewal-metrics", memberId] as const,
};

export function useRenewalMetrics(memberId: string, options: { enabled?: boolean } = {}) {
  return useQuery<RenewalMetricsResult>({
    queryKey: renewalMetricsKeys.member(memberId),
    queryFn: () => getRenewalMetrics(memberId),
    enabled: options.enabled ?? true,
    staleTime: 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
}
