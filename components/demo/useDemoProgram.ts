"use client";

import { useState } from "react";

import { DEMO_PICK_PARAM, encodeDemoPick } from "@/lib/demo-pick";
import {
  CHECKPOINT_WEEKS,
  PROGRAM_LEVELS,
  SAMPLE_MEASURES,
  buildProgramReport,
  levelForPhase,
  phaseWeeks,
  safetySignal,
  viewOf,
  type MeasureKey,
  type MeasureValues,
  type ProgramDecision,
} from "@/lib/demo-program";
import { DEMO_MEMBER_SEEDS, demoMemberHomeworkPath } from "@/lib/demo-seed";
import { useDemoProgramStore } from "@/stores/demo-program-store";

export const PROGRAM_MEMBER_NAME = DEMO_MEMBER_SEEDS[0]?.name ?? "회원";

/** 12주 체험 화면이 그릴 값과 행동. 전이 규칙은 lib/demo-program.ts 가 갖는다. */
export function useDemoProgram() {
  const { program, save, finish, back, restart } = useDemoProgramStore();
  const view = viewOf(program);

  /** 단계가 바뀌면 새 화면의 맨 위부터 보이게 한다. */
  const move = (action: () => void) => () => {
    action();
    window.scrollTo({ top: 0 });
  };

  return {
    program,
    view,
    /** 지금까지 끝낸 측정 수 (진행 표시용) */
    measured: view.kind === "report" ? CHECKPOINT_WEEKS.length : view.kind === "phase" ? view.phase + 1 : view.checkpoint,
    save: (values: MeasureValues, decision: ProgramDecision) => move(() => save(values, decision))(),
    finish: move(finish),
    back: move(back),
    restart: move(restart),
  };
}

/** 측정 입력. 이미 저장한 값이 있으면 그 값, 없으면 샘플 값으로 시작한다. */
export function useMeasureForm(checkpoint: number) {
  const records = useDemoProgramStore((state) => state.program.records);
  const [values, setValues] = useState<MeasureValues>(() => records[checkpoint]?.values ?? SAMPLE_MEASURES[checkpoint]);
  const previous = checkpoint > 0 ? (records[checkpoint - 1]?.values ?? null) : null;

  return {
    values,
    previous,
    signal: safetySignal(values, previous),
    setValue: (key: MeasureKey, value: number) => setValues((current) => ({ ...current, [key]: value })),
  };
}

export function useProgramPhase(phase: number) {
  const records = useDemoProgramStore((state) => state.program.records);
  const levelIndex = levelForPhase(records, phase);
  const level = PROGRAM_LEVELS[levelIndex];
  const memberPath = `${demoMemberHomeworkPath(PROGRAM_MEMBER_NAME)}&${new URLSearchParams({
    [DEMO_PICK_PARAM]: encodeDemoPick(level.items),
  }).toString()}`;
  return { level, held: phase > 0 && records[phase]?.decision === "hold", weeks: phaseWeeks(phase), memberPath };
}

export function useProgramReport() {
  const records = useDemoProgramStore((state) => state.program.records);
  const [measure, setMeasure] = useState<MeasureKey>("discomfort");
  return { records, report: buildProgramReport(records), measure, setMeasure };
}
