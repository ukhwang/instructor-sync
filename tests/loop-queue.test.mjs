import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const { reviewPriority, sortReviewWorkouts, LOOP_FEEL_LABEL, PAIN_AREA_BODY_PART, FREQUENCY_LABEL } =
  loadModule('lib/loop-types.ts');

const workout = (id, patch = {}) => ({
  workoutId: id,
  memberId: 'member-1',
  memberName: '합성 회원',
  performedOn: '2026-12-08',
  kind: 'home',
  feel: null,
  memberNote: null,
  trainerComment: null,
  reviewed: false,
  items: [],
  alerts: [],
  ...patch,
});

test('확인할 기록: 미확인 위험 알림 > 통증 > 일반 > 확인 완료 순으로 정렬된다', () => {
  const items = [
    workout('done', { reviewed: true, performedOn: '2026-12-09' }),
    workout('normal', { performedOn: '2026-12-07' }),
    workout('pain', { feel: 'hurt', performedOn: '2026-12-06' }),
    workout('alert', { alerts: [{ id: 'a1', reason: 'pain_high', ackedAt: null }], performedOn: '2026-12-05' }),
  ];

  assert.deepEqual(
    sortReviewWorkouts(items).map((item) => item.workoutId),
    ['alert', 'pain', 'normal', 'done'],
  );
  assert.equal(reviewPriority(items[3]), 'alert');
  assert.equal(reviewPriority(items[2]), 'pain');
  assert.equal(reviewPriority(items[1]), 'normal');
  assert.equal(reviewPriority(items[0]), 'done');
});

test('확인할 기록: 7점 이상·저림도 통증으로 올리고, 확인한 알림은 우선순위를 낮춘다', () => {
  const highPain = workout('high', { items: [{ name: '버드독', completed: true, painScore: 7, numbness: false }] });
  const numbness = workout('numb', { items: [{ name: '버드독', completed: true, painScore: 2, numbness: true }] });
  const acked = workout('acked', { alerts: [{ id: 'a1', reason: 'numbness', ackedAt: '2026-12-08T01:00:00Z' }] });

  assert.equal(reviewPriority(highPain), 'pain');
  assert.equal(reviewPriority(numbness), 'pain');
  assert.equal(reviewPriority(acked), 'normal');
});

test('확인할 기록: 같은 우선순위면 최근 수행일이 먼저 온다', () => {
  const items = [
    workout('old', { performedOn: '2026-12-01' }),
    workout('new', { performedOn: '2026-12-08' }),
  ];
  assert.deepEqual(sortReviewWorkouts(items).map((item) => item.workoutId), ['new', 'old']);
});

test('회원 화면 라벨: 체감 3택과 부위 코드가 한 언어로 묶여 있다', () => {
  assert.equal(LOOP_FEEL_LABEL.good, '괜찮았어요');
  assert.equal(LOOP_FEEL_LABEL.uneasy, '약간 불편');
  assert.equal(LOOP_FEEL_LABEL.hurt, '많이 아픔');
  assert.deepEqual(PAIN_AREA_BODY_PART, { 허리: 'lower_back', 무릎: 'knee', 어깨: 'shoulder', 목: 'neck' });
  assert.equal(FREQUENCY_LABEL.every_other, '격일');
});
