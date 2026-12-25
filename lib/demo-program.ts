import { z } from "zod";

import type { DemoPickItem } from "./demo-pick";

/* ────────────────────────────────────────────────────────────
 * 체험 모드: 12주 프로그램 (/demo/program)
 *
 * 4주 플랜 3개를 측정 4번(시작·4주·8주·12주)으로 잇는다.
 * - 순수 데이터 + 순수 전이 함수만 둔다. 네트워크·DB·저장소 접근 없음.
 * - 다음 단계로 갈지는 앱이 정하지 않는다. 원장이 고른다.
 * - 효과를 단정하지 않는다. 리포트는 입력한 숫자를 그대로 비교만 한다.
 * - 운동 구성은 시연용 예시다. 전문가 검토를 받은 프로그램이 아니다.
 * ──────────────────────────────────────────────────────────── */

export const PROGRAM_TITLE = "허리 편한 움직임 12주";
export const PROGRAM_WEEKS = 12;
export const PHASE_WEEKS = 4;
export const SESSIONS_PER_WEEK = 3;

/** submit_workout RPC 의 위험 알림 규칙(pain_high ≥7, pain_jump ≥+3)과 같은 기준 */
export const DISCOMFORT_STOP = 7;
export const DISCOMFORT_JUMP = 3;

export const MEASURE_KEYS = ["discomfort", "plankSec", "reachCm"] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];

export interface MeasureMeta {
  label: string;
  hint: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  better: "up" | "down";
}

export const MEASURES: Record<MeasureKey, MeasureMeta> = {
  discomfort: { label: "허리 불편감", hint: "0 없음 · 10 아주 심함", unit: "점", min: 0, max: 10, step: 1, better: "down" },
  plankSec: { label: "플랭크 버티기", hint: "자세가 무너지기 전까지", unit: "초", min: 0, max: 180, step: 5, better: "up" },
  reachCm: { label: "앞으로 숙이기", hint: "손끝에서 바닥까지 거리", unit: "cm", min: 0, max: 60, step: 1, better: "down" },
};

const measureValue = (key: MeasureKey) => z.number().int().min(MEASURES[key].min).max(MEASURES[key].max);

export const measureValuesSchema = z.object({
  discomfort: measureValue("discomfort"),
  plankSec: measureValue("plankSec"),
  reachCm: measureValue("reachCm"),
});
export type MeasureValues = z.infer<typeof measureValuesSchema>;

/** advance: 다음 단계로 · hold: 지금 운동을 4주 더 */
export const decisionSchema = z.enum(["advance", "hold"]);
export type ProgramDecision = z.infer<typeof decisionSchema>;

const recordSchema = z.object({ values: measureValuesSchema, decision: decisionSchema });
export type ProgramRecord = z.infer<typeof recordSchema>;

export const CHECKPOINT_WEEKS = [0, 4, 8, 12] as const;
const LAST_CHECKPOINT = CHECKPOINT_WEEKS.length - 1;
/** 측정0 → 운동0 → 측정1 → 운동1 → 측정2 → 운동2 → 측정3 → 리포트 */
const REPORT_STEP = CHECKPOINT_WEEKS.length * 2 - 1;

export const programStateSchema = z
  .object({
    step: z.number().int().min(0).max(REPORT_STEP),
    records: z.array(recordSchema).max(CHECKPOINT_WEEKS.length),
  })
  .refine((state) => state.records.length >= Math.ceil(state.step / 2), { message: "측정 기록이 빠져 있어요" });
export type ProgramState = z.infer<typeof programStateSchema>;

export const INITIAL_PROGRAM: ProgramState = { step: 0, records: [] };

export type ProgramView =
  | { kind: "measure"; checkpoint: number }
  | { kind: "phase"; phase: number }
  | { kind: "report" };

export function viewOf(state: ProgramState): ProgramView {
  if (state.step >= REPORT_STEP) return { kind: "report" };
  const index = Math.floor(state.step / 2);
  return state.step % 2 === 0 ? { kind: "measure", checkpoint: index } : { kind: "phase", phase: index };
}

export interface ProgramLevel {
  name: string;
  goal: string;
  items: DemoPickItem[];
}

/** 이름은 운동 카탈로그에 있는 동작만 쓴다 (tests/demo-program.test.mjs 가 확인) */
export const PROGRAM_LEVELS: readonly ProgramLevel[] = [
  {
    name: "적응",
    goal: "허리에 힘을 덜 주고 배와 엉덩이를 쓰는 감각을 익혀요.",
    items: [
      { name: "골반 기울이기", sets: 2, reps: "10회" },
      { name: "데드버그", sets: 2, reps: "8회" },
      { name: "글루트 브릿지", sets: 2, reps: "12회" },
    ],
  },
  {
    name: "강화",
    goal: "버티는 시간을 늘려 몸통 힘을 키워요.",
    items: [
      { name: "데드버그", sets: 3, reps: "10회" },
      { name: "글루트 브릿지", sets: 3, reps: "15회" },
      { name: "사이드 플랭크", sets: 2, reps: "20초" },
    ],
  },
  {
    name: "유지",
    goal: "혼자서도 이어 갈 수 있는 루틴으로 굳혀요.",
    items: [
      { name: "맥길 빅3 컬업", sets: 3, reps: "10회" },
      { name: "사이드 플랭크", sets: 3, reps: "30초" },
      { name: "베어 홀드", sets: 3, reps: "20초" },
    ],
  },
];

/** 그 4주에 실제로 하는 단계. '더 하기'를 고른 만큼 뒤로 밀린다. */
export function levelForPhase(records: readonly ProgramRecord[], phase: number): number {
  return records.slice(1, phase + 1).filter((record) => record.decision === "advance").length;
}

export type SafetySignal = "stop" | "jump" | null;

export function safetySignal(values: MeasureValues, previous: MeasureValues | null): SafetySignal {
  if (values.discomfort >= DISCOMFORT_STOP) return "stop";
  if (previous && values.discomfort - previous.discomfort >= DISCOMFORT_JUMP) return "jump";
  return null;
}

/** 측정 저장. 앞 측정을 고치면 그 뒤 기록은 근거가 바뀌므로 지운다. */
export function saveCheckpoint(state: ProgramState, values: MeasureValues, decision: ProgramDecision): ProgramState {
  const view = viewOf(state);
  const parsed = measureValuesSchema.safeParse(values);
  if (view.kind !== "measure" || !parsed.success) return state;
  // 불편감이 높으면 다음 4주를 시작하지 않는다. 마지막 측정은 기록만 남기고 리포트로 간다.
  if (view.checkpoint < LAST_CHECKPOINT && parsed.data.discomfort >= DISCOMFORT_STOP) return state;
  return {
    step: state.step + 1,
    records: [...state.records.slice(0, view.checkpoint), { values: parsed.data, decision }],
  };
}

export function finishPhase(state: ProgramState): ProgramState {
  return viewOf(state).kind === "phase" ? { ...state, step: state.step + 1 } : state;
}

export function goBack(state: ProgramState): ProgramState {
  return state.step > 0 ? { ...state, step: state.step - 1 } : state;
}

/* ───────────── 샘플 값 (합성 데이터) ───────────── */

export const SAMPLE_MEASURES: readonly MeasureValues[] = [
  { discomfort: 6, plankSec: 25, reachCm: 18 },
  { discomfort: 5, plankSec: 40, reachCm: 14 },
  { discomfort: 3, plankSec: 55, reachCm: 9 },
  { discomfort: 2, plankSec: 70, reachCm: 6 },
];

/** 주차별 숙제를 한 날 수 (주 3회 중) */
export const SAMPLE_WEEKLY_DONE: readonly number[] = [3, 3, 2, 3, 3, 2, 3, 3, 3, 3, 3, 2];

export function phaseWeeks(phase: number): { week: number; done: number }[] {
  const start = phase * PHASE_WEEKS;
  return SAMPLE_WEEKLY_DONE.slice(start, start + PHASE_WEEKS).map((done, index) => ({ week: start + index + 1, done }));
}

/* ───────────── 비교·리포트 ───────────── */

export type ChangeTone = "better" | "same" | "worse";

export function compareMeasure(key: MeasureKey, from: number, to: number): { tone: ChangeTone; text: string } {
  const diff = to - from;
  if (diff === 0) return { tone: "same", text: "변화 없음" };
  const improved = MEASURES[key].better === "up" ? diff > 0 : diff < 0;
  return {
    tone: improved ? "better" : "worse",
    text: `${Math.abs(diff)}${MEASURES[key].unit} ${diff > 0 ? "늘었어요" : "줄었어요"}`,
  };
}

export interface ProgramReport {
  changes: { key: MeasureKey; from: number; to: number; tone: ChangeTone; text: string }[];
  done: number;
  planned: number;
  /** 원장이 상담 때 꺼낼 질문. 결과에 따라 달라진다. */
  talk: string;
}

export function buildProgramReport(records: readonly ProgramRecord[]): ProgramReport | null {
  if (records.length < CHECKPOINT_WEEKS.length) return null;
  const first = records[0].values;
  const last = records[LAST_CHECKPOINT].values;
  const changes = MEASURE_KEYS.map((key) => ({
    key,
    from: first[key],
    to: last[key],
    ...compareMeasure(key, first[key], last[key]),
  }));
  const stop = last.discomfort >= DISCOMFORT_STOP;
  const worse = changes.filter((change) => change.tone === "worse");
  const better = changes.filter((change) => change.tone === "better");
  let talk: string;
  if (stop) {
    talk = "지금은 재등록 이야기보다 몸 상태 확인이 먼저예요. 진료를 받아 보시도록 안내해 주세요.";
  } else if (worse.length > 0) {
    talk = `${worse.map((change) => MEASURES[change.key].label).join(", ")} 기록은 시작보다 아쉬워요. 언제 불편했는지 먼저 물어보고 다음 계획을 정해요.`;
  } else if (better.length > 0) {
    talk = "가장 달라졌다고 느끼는 순간이 언제인지 물어보고, 다음 12주 목표를 함께 정해요.";
  } else {
    talk = "숫자는 시작과 같아요. 일상에서 달라진 점이 있는지 묻고, 목표를 다시 정해요.";
  }
  return {
    changes,
    done: SAMPLE_WEEKLY_DONE.reduce((sum, value) => sum + value, 0),
    planned: PROGRAM_WEEKS * SESSIONS_PER_WEEK,
    talk,
  };
}
