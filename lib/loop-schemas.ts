import { z } from "zod";
import { discomfortReportSchema } from "@/lib/discomfort/body-maps";

/* ────────────────────────────────────────────────────────────
 * 운동 루프(3단계) Server Action 입력 검증.
 * 화면과 서버가 같은 규칙을 쓴다.
 * ──────────────────────────────────────────────────────────── */

export const PRECHECK_CONDITIONS = ["good", "ok", "bad"] as const;
export const LOOP_FEELS = ["good", "uneasy", "hurt"] as const;
export const FREQUENCY_KINDS = ["daily", "every_other", "weekly_n"] as const;

export const savePrecheckInputSchema = z.object({
  token: z.string().min(1).max(128),
  condition: z.enum(PRECHECK_CONDITIONS),
  pain: z.number().int().min(0).max(10).nullable(),
  requestId: z.uuid(),
});
export type SavePrecheckInput = z.infer<typeof savePrecheckInputSchema>;

export const surveyItemSchema = z.object({
  itemId: z.string().min(1),
  exerciseId: z.uuid().nullable(),
  completed: z.boolean(),
});
export type SurveyItemInput = z.infer<typeof surveyItemSchema>;

export const submitSurveyInputSchema = z.object({
  token: z.string().min(1).max(128),
  homeworkId: z.string().min(1),
  requestId: z.uuid(),
  feel: z.enum(LOOP_FEELS),
  mood: z.enum(["good", "hard", "pain"]),
  items: z.array(surveyItemSchema).max(20),
  painBodyPartId: z.string().min(1).max(32).nullable(),
  painAreaLabels: z.array(z.string().min(1).max(10)).max(8),
  painScore: z.number().int().min(0).max(10).nullable(),
  numbness: z.boolean(),
  discomfortReport: discomfortReportSchema.nullable().optional(),
  completedSets: z.number().int().nonnegative(),
  totalSets: z.number().int().positive(),
  memo: z.string().max(500).nullable(),
});
export type SubmitSurveyInput = z.infer<typeof submitSurveyInputSchema>;

const classItemSchema = z.object({
  exerciseId: z.uuid(),
  completed: z.boolean(),
  doneSets: z.number().int().min(0).max(99).nullable().optional(),
  doneReps: z.number().int().min(0).max(999).nullable().optional(),
  doneSeconds: z.number().int().min(0).max(7200).nullable().optional(),
  measuredValue: z.number().min(0).max(999999).nullable().optional(),
});

const planItemSchema = z.object({
  orderIndex: z.number().int().min(1).max(20),
  name: z.string().min(1).max(120),
  cue: z.string().min(1).max(300),
  targetSets: z.number().int().min(1).max(99),
  targetReps: z.string().min(1).max(40),
  exerciseId: z.uuid().nullable(),
  frequencyKind: z.enum(FREQUENCY_KINDS),
  perWeek: z.number().int().min(1).max(7).nullable(),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export const completeLessonInputSchema = z.object({
  lessonId: z.uuid(),
  requestId: z.uuid(),
  classItems: z.array(classItemSchema).max(20),
  planItems: z.array(planItemSchema).max(3),
  why: z.string().min(1).max(400).nullable(),
});
export type CompleteLessonInput = z.infer<typeof completeLessonInputSchema>;

export const reviewWorkoutsInputSchema = z.object({
  workoutIds: z.array(z.uuid()).min(1).max(50),
  comment: z.string().max(300).nullable(),
  requestId: z.uuid(),
});
export type ReviewWorkoutsInput = z.infer<typeof reviewWorkoutsInputSchema>;

export const ackRiskAlertInputSchema = z.object({
  alertId: z.uuid(),
  note: z.string().max(300).nullable(),
});
export type AckRiskAlertInput = z.infer<typeof ackRiskAlertInputSchema>;

export const saveConditionInputSchema = z.object({
  memberId: z.uuid(),
  bodyPartId: z.string().min(2).max(32),
  conditionKind: z.enum(["pain", "post_op", "rom_limit", "weakness"]),
  severity: z.enum(["mild", "moderate", "severe"]),
  side: z.enum(["L", "R", "B"]).nullable(),
  startedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  requestId: z.uuid(),
});
export type SaveConditionInput = z.infer<typeof saveConditionInputSchema>;

export const lessonContextInputSchema = z.object({
  lessonId: z.string().min(1).max(64),
  memberId: z.string().min(1).max(64),
  memberName: z.string().min(1).max(40),
  startsAt: z.string().min(1).max(64),
});
export type LessonContextInput = z.infer<typeof lessonContextInputSchema>;
