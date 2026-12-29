import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const program = loadModule('lib/demo-program.ts');
const pick = loadModule('lib/demo-pick.ts');
const catalog = loadModule('lib/exercises/demo-pick-catalog.ts');
const S = program.SAMPLE_MEASURES;

function run(decisions, measures = S) {
  let state = program.INITIAL_PROGRAM;
  measures.forEach((values, index) => {
    state = program.saveCheckpoint(state, values, decisions[index] ?? 'advance');
    state = program.finishPhase(state);
  });
  return state;
}

test('12주: 측정 4번과 4주 운동 3번을 지나 리포트에 도착한다', () => {
  const kinds = [];
  let state = program.INITIAL_PROGRAM;
  for (let i = 0; i < 8; i += 1) {
    const view = program.viewOf(state);
    kinds.push(view.kind);
    if (view.kind === 'measure') state = program.saveCheckpoint(state, S[view.checkpoint], 'advance');
    else state = program.finishPhase(state);
    assert.equal(program.programStateSchema.safeParse(state).success, true);
  }
  assert.deepEqual(kinds, ['measure', 'phase', 'measure', 'phase', 'measure', 'phase', 'measure', 'report']);
});

test('12주: 단계는 원장이 고른 만큼만 올라간다', () => {
  const levels = (decisions) => [0, 1, 2].map((phase) => program.levelForPhase(run(decisions).records, phase));
  assert.deepEqual(levels(['advance', 'advance', 'advance']), [0, 1, 2]);
  assert.deepEqual(levels(['advance', 'hold', 'advance']), [0, 0, 1]);
  assert.deepEqual(levels(['advance', 'hold', 'hold']), [0, 0, 0]);
});

test('12주: 불편감 7점 이상이면 다음 4주를 시작하지 않고, 마지막 측정만 기록한다', () => {
  const high = { ...S[0], discomfort: 7 };
  assert.equal(program.saveCheckpoint(program.INITIAL_PROGRAM, high, 'advance'), program.INITIAL_PROGRAM);
  const finished = run([], [S[0], S[1], S[2], high]);
  assert.equal(program.viewOf(finished).kind, 'report');
  assert.match(program.buildProgramReport(finished.records).talk, /진료/);
});

test('12주: 안전 신호는 7점 이상과 3점 이상 상승에서만 뜬다', () => {
  const at = (discomfort) => ({ ...S[0], discomfort });
  assert.equal(program.safetySignal(at(6), at(4)), null);
  assert.equal(program.safetySignal(at(6), at(3)), 'jump');
  assert.equal(program.safetySignal(at(7), null), 'stop');
});

test('12주: 앞 측정을 고치면 그 뒤 기록은 지운다', () => {
  let state = run([]);
  for (let i = 0; i < 5; i += 1) state = program.goBack(state);
  assert.deepEqual(program.viewOf(state), { kind: 'measure', checkpoint: 1 });
  state = program.saveCheckpoint(state, S[1], 'hold');
  assert.equal(state.records.length, 2);
});

test('12주: 범위를 벗어난 값과 기록이 빠진 저장 상태는 거절한다', () => {
  assert.equal(program.saveCheckpoint(program.INITIAL_PROGRAM, { ...S[0], plankSec: 999 }, 'advance'), program.INITIAL_PROGRAM);
  assert.equal(program.programStateSchema.safeParse({ step: 7, records: [] }).success, false);
});

test('12주: 리포트는 좋아진 것과 나빠진 것을 그대로 말한다', () => {
  const good = program.buildProgramReport(run([]).records);
  assert.deepEqual(good.changes.map((c) => [c.text, c.tone]), [
    ['4점 줄었어요', 'better'], ['45초 늘었어요', 'better'], ['12cm 줄었어요', 'better'],
  ]);
  assert.deepEqual([good.done, good.planned], [33, 36]);
  const bad = program.buildProgramReport(run([], [S[0], S[1], S[2], { ...S[0], plankSec: 20 }]).records);
  assert.match(bad.talk, /플랭크 버티기 기록은 시작보다 아쉬워요/);
  assert.equal(program.buildProgramReport([]), null);
});

test('12주: 모든 운동이 카탈로그에 있고 회원 링크로 그대로 넘어간다', () => {
  for (const level of program.PROGRAM_LEVELS) {
    assert.deepEqual(pick.parseDemoPick(pick.encodeDemoPick(level.items)), level.items);
    const resolved = catalog.resolveDemoPicks(level.items);
    assert.equal(resolved.length, level.items.length);
    assert.ok(
      resolved.every((item) => item.posterUrl?.startsWith('/exercise-media/') && item.posterUrl.endsWith('.svg')),
      level.name,
    );
  }
});
