/* ────────────────────────────────────────────────────────────
 * 운동 루프(3단계) 화면이 주고받는 값의 모양.
 * 서버(lib/loop-server.ts)와 클라이언트 컴포넌트가 함께 쓴다.
 * ──────────────────────────────────────────────────────────── */

import {
  maxDiscomfortSymptom,
  type DiscomfortReport,
} from "@/lib/discomfort/body-maps";

export type LoopFeel = "good" | "uneasy" | "hurt";
export type PrecheckCondition = "good" | "ok" | "bad";

export const LOOP_FEEL_LABEL: Record<LoopFeel, string> = {
  good: "괜찮았어요",
  uneasy: "약간 불편",
  hurt: "많이 아픔",
};

export const PRECHECK_LABEL: Record<PrecheckCondition, string> = {
  good: "컨디션 좋아요",
  ok: "그럭저럭이에요",
  bad: "안 좋아요",
};

/** 통증 부위 코드(body_parts.id) — 회원 화면의 4개 선택지를 같은 언어로 묶는다. */
export const PAIN_AREA_BODY_PART: Record<string, string> = {
  허리: "lower_back",
  무릎: "knee",
  어깨: "shoulder",
  목: "neck",
};

export const BODY_PART_LABEL: Record<string, string> = {
  lower_back: "허리",
  knee: "무릎",
  shoulder: "어깨",
  neck: "목",
  hip: "골반·고관절",
  ankle: "발목",
  foot: "발",
  elbow: "팔꿈치",
  wrist: "손목",
  upper_back: "등 상부",
  trapezius: "목·승모",
  scapula: "날개뼈 안쪽",
  si_joint: "골반 위(천장)",
  glute: "엉덩이(둔근)",
  other: "기타",
};

export type FrequencyKind = "daily" | "every_other" | "weekly_n";

export const FREQUENCY_LABEL: Record<FrequencyKind, string> = {
  daily: "매일",
  every_other: "격일",
  weekly_n: "주 3회",
};

export interface LoopPlanItem {
  homeworkItemId: string;
  exerciseId: string | null;
  name: string;
  orderIndex: number;
  frequencyKind: FrequencyKind | null;
  perWeek: number | null;
  stoppedOn: string | null;
  measureUnit: string | null;
  isAssessment: boolean;
}

export interface MemberLoop {
  plan: {
    id: string;
    planState: "active" | "ended" | null;
    endsOn: string | null;
    items: LoopPlanItem[];
  };
  nextLesson: {
    id: string;
    startsAt: string;
    precheck: { condition: PrecheckCondition | null; pain: number | null; at: string } | null;
  } | null;
  trainerComment: { text: string; at: string | null; performedOn: string | null } | null;
  recent: Array<{ performedOn: string; feel: LoopFeel | null; reviewed: boolean }>;
}

/** 위험 알림 사유 → 화면 문구 */
export const RISK_REASON_LABEL: Record<string, string> = {
  pain_high: "통증 7점 이상",
  pain_jump: "지난번보다 통증이 올라감",
  numbness: "찌릿·저림",
  sharp_discomfort: "시큰·걸림 주의",
};

export type RiskReason = keyof typeof RISK_REASON_LABEL;

export function alertSeverity(reason: string): "danger" | "warning" {
  return reason === "sharp_discomfort" ? "warning" : "danger";
}

export interface ReviewItemSummary {
  name: string;
  completed: boolean;
  painScore: number | null;
  numbness: boolean;
  painBodyPartId: string | null;
  discomfortReport?: DiscomfortReport | null;
}

export interface ReviewAlert {
  id: string;
  reason: string;
  ackedAt: string | null;
}

export interface ReviewWorkout {
  workoutId: string;
  memberId: string;
  memberName: string;
  performedOn: string;
  kind: "class" | "home";
  feel: LoopFeel | null;
  memberNote: string | null;
  trainerComment: string | null;
  reviewed: boolean;
  items: ReviewItemSummary[];
  alerts: ReviewAlert[];
  discomfortReport?: DiscomfortReport | null;
}

/** 2일 넘게 숙제 기록이 없는 회원 (확인할 기록의 ⓐ 예외) */
export interface IdleMember {
  memberId: string;
  memberName: string;
  lastPerformedOn: string | null;
  days: number | null;
}

export interface ReviewQueue {
  workouts: ReviewWorkout[];
  idleMembers: IdleMember[];
}

export type ReviewPriority = "alert" | "pain" | "normal" | "done";

/** 예외 우선 정렬: Red(미확인 위험 알림·찌릿) → Yellow(시큰·통증 주의) → 일반 → 확인 완료 */
export function reviewPriority(item: ReviewWorkout): ReviewPriority {
  const unacked = item.alerts.filter((alert) => !alert.ackedAt);
  if (unacked.some((alert) => alertSeverity(alert.reason) === "danger")) return "alert";
  const topSymptom = maxDiscomfortSymptom(item.discomfortReport);
  if (topSymptom === "tingle") return item.reviewed ? "done" : "alert";
  if (unacked.some((alert) => alertSeverity(alert.reason) === "warning")) return "pain";
  if (topSymptom === "sharp") return item.reviewed ? "done" : "pain";
  const highPain = item.items.some(
    (entry) => (entry.painScore ?? 0) >= 7 || entry.numbness,
  );
  if (highPain || item.feel === "hurt") return "pain";
  return item.reviewed ? "done" : "normal";
}

const PRIORITY_ORDER: Record<ReviewPriority, number> = { alert: 0, pain: 1, normal: 2, done: 3 };

export function sortReviewWorkouts(items: readonly ReviewWorkout[]): ReviewWorkout[] {
  return [...items].sort((a, b) => {
    const byPriority = PRIORITY_ORDER[reviewPriority(a)] - PRIORITY_ORDER[reviewPriority(b)];
    if (byPriority !== 0) return byPriority;
    return a.performedOn < b.performedOn ? 1 : a.performedOn > b.performedOn ? -1 : 0;
  });
}

export interface LoopItemResultInput {
  itemId: string;
  completed: boolean;
  painScore?: number | null;
  numbness?: boolean;
  painBodyPartId?: string | null;
}

export interface ClassItemInput {
  exerciseId: string;
  completed: boolean;
  doneSets?: number | null;
  doneReps?: number | null;
  doneSeconds?: number | null;
  measuredValue?: number | null;
}

export interface PlanItemInput {
  orderIndex: number;
  name: string;
  cue: string;
  targetSets: number;
  targetReps: string;
  exerciseId: string | null;
  frequencyKind: FrequencyKind;
  perWeek: number | null;
  startsOn: string | null;
  measuredValue?: number | null;
}

export interface LoopExerciseOption {
  exerciseId: string;
  name: string;
  measureUnit: string | null;
  isAssessment: boolean;
  /** 지난 수업에서 했던 동작이면 true (기본 체크) */
  lastDone: boolean;
  lastPainScore: number | null;
}
