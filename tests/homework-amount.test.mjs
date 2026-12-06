import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const {
  parseRepsAmount,
  formatRepsAmount,
  stepRepsAmount,
  switchRepsAmountKind,
  repsAmountValueLabel,
  formatHomeworkItemAmount,
  estimateItemSetSeconds,
} = loadModule('lib/homework-amount.ts');
const { inferCoachFromRepsLabel } = loadModule('lib/coach.ts');

test('저장 라벨을 종류·값·각·템포로 해석한다', () => {
  assert.deepEqual(parseRepsAmount('10회'), { kind: 'reps', value: 10, perSide: false, tempoSec: null });
  assert.deepEqual(parseRepsAmount('12회 (각)'), { kind: 'reps', value: 12, perSide: true, tempoSec: null });
  assert.deepEqual(parseRepsAmount('10회 (5초 유지)'), { kind: 'reps', value: 10, perSide: false, tempoSec: 5 });
  assert.deepEqual(parseRepsAmount('30초 (각)'), { kind: 'hold', value: 30, perSide: true, tempoSec: null });
  assert.deepEqual(parseRepsAmount(''), { kind: 'reps', value: 10, perSide: false, tempoSec: null });
});

test('해석한 값을 다시 저장 라벨로 쓴다 — 음성 코치가 같은 값으로 읽는다', () => {
  const label = formatRepsAmount({ kind: 'reps', value: 5, perSide: true, tempoSec: null });
  assert.equal(label, '5회 (각)');
  const coach = inferCoachFromRepsLabel(label);
  assert.equal(coach.default_effort_kind, 'reps');
  assert.equal(coach.default_reps, 5);
  assert.equal(coach.default_per_side, true);

  const holdLabel = formatRepsAmount({ kind: 'hold', value: 40, perSide: false, tempoSec: null });
  assert.equal(holdLabel, '40초');
  const holdCoach = inferCoachFromRepsLabel(holdLabel);
  assert.equal(holdCoach.default_effort_kind, 'hold');
  assert.equal(holdCoach.default_hold_seconds, 40);
});

test('횟수는 1회, 시간은 5초 단위로 조절하고 DB 한계에서 멈춘다', () => {
  assert.equal(stepRepsAmount('10회', -1), '9회');
  assert.equal(stepRepsAmount('10회', 1), '11회');
  assert.equal(stepRepsAmount('10회 (각)', 1), '11회 (각)');
  assert.equal(stepRepsAmount('30초 (각)', 1), '35초 (각)');
  assert.equal(stepRepsAmount('30초', -1), '25초');
  assert.equal(stepRepsAmount('1회', -1), '1회');
  assert.equal(stepRepsAmount('50회', 1), '50회');
  assert.equal(stepRepsAmount('5초', -1), '5초', 'DB CHECK 하한(1초)보다 안전한 표시 하한');
  assert.equal(stepRepsAmount('300초', 1), '300초');
});

test('회 ↔ 초 전환은 10회 / 30초 기본값으로 시작하고 각 여부를 지킨다', () => {
  assert.equal(switchRepsAmountKind('12회 (각)', 'hold'), '30초 (각)');
  assert.equal(switchRepsAmountKind('30초', 'reps'), '10회');
  assert.equal(switchRepsAmountKind('10회', 'reps'), '10회');
  assert.equal(repsAmountValueLabel(parseRepsAmount('30초 (각)')), '30초');
  assert.equal(repsAmountValueLabel(parseRepsAmount('5회')), '5회');
});

test('회원 화면 수량은 원장이 저장한 문장을 그대로 쓰고, hold 운동을 회로 바꾸지 않는다', () => {
  assert.equal(formatHomeworkItemAmount({ target_reps: '5회', reps: 5 }), '5회');
  assert.equal(formatHomeworkItemAmount({ target_reps: '30초 (각)', reps: 30 }), '30초 (각)');
  assert.equal(formatHomeworkItemAmount({ reps: 8 }), '8회');
  assert.equal(formatHomeworkItemAmount({ durationSec: 45 }), '45초');
  assert.equal(formatHomeworkItemAmount({}), null);

  // 예상 소요 시간: hold 는 버티는 초, reps 는 1회당 초 × 횟수
  assert.equal(estimateItemSetSeconds({ target_reps: '30초', hold_seconds: 30, seconds_per_rep: 3 }), 30);
  assert.equal(estimateItemSetSeconds({ target_reps: '10회', seconds_per_rep: 3 }), 30);
  assert.equal(estimateItemSetSeconds({ target_reps: '10회', seconds_per_rep: 5 }), 50);
});
