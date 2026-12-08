"use client";

import { use } from "react";

import { DemoMemberSummary } from "@/components/demo/DemoMemberSummary";

export default function DemoMemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DemoMemberSummary memberId={id} />;
}
