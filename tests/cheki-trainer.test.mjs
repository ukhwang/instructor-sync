import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './load-module.mjs';

const { dashboardCue, memberListCue, homeworkCue, TRAINER_CUE_MAX_LENGTH } = loadModule('lib/cheki/trainer.ts');
const { CHEKI_SCENES } = loadModule('lib/cheki/types.ts');

const base = {
  memberCount: 3,
  careCount: 0,
  painCount: 0,
  lessonCount: 2,
  remainingLessonCount: 2,
  pendingHomeworkCount: 0,
};

const assertCue = (cue) => {
  assert.ok(CHEKI_SCENES.includes(cue.scene), `등록되지 않은 장면: ${cue.scene}`);
  assert.equal(typeof cue.message, 'string');
  assert.ok(cue.message.trim().length > 0, '대사가 비어 있다');
  assert.ok(cue.message.length <= TRAINER_CUE_MAX_LENGTH, `대사가 길다(${cue.message.length}): ${cue.message}`);
  assert.ok(['attention', 'calm', 'done', 'work'].includes(cue.tone), `알 수 없는 톤: ${cue.tone}`);
  return cue;
};

test('대시보드: 회원이 없으면 등록을 안내하고 실수를 지어내지 않는다', () => {
  const cue = assertCue(dashboardCue({ ...base, memberCount: 0, lessonCount: 0, remainingLessonCount: 0 }));
  assert.equal(cue.scene, 'idle');
  assert.match(cue.message, /첫 회원/);
});

test('대시보드: 통증 회원이 케어 큐보다 먼저다', () => {
  const cue = assertCue(dashboardCue({ ...base, painCount: 2, careCount: 3 }));
  assert.equal(cue.scene, 'bandage');
  assert.equal(cue.tone, 'attention');
  assert.match(cue.message, /2명/);
});

test('대시보드: 케어 큐가 있으면 의심 표정으로 먼저 챙길 회원을 알린다', () => {
  const cue = assertCue(dashboardCue({ ...base, careCount: 4 }));
  assert.equal(cue.scene, 'suspicious');
  assert.equal(cue.tone, 'attention');
  assert.match(cue.message, /4명/);
});

test('대시보드: 수업도 특이사항도 없으면 여유로운 하루라고 말한다', () => {
  const cue = assertCue(dashboardCue({ ...base, lessonCount: 0, remainingLessonCount: 0 }));
  assert.equal(cue.scene, 'idle');
  assert.match(cue.message, /여유로운/);
});

test('대시보드: 오늘 할 일이 다 끝났으면 체크! 로 축하한다', () => {
  const cue = assertCue(dashboardCue({ ...base, remainingLessonCount: 0, pendingHomeworkCount: 0 }));
  assert.equal(cue.scene, 'check');
  assert.equal(cue.tone, 'done');
});

test('대시보드: 남은 수업과 기록 대기 상태를 구분한다', () => {
  const clean = assertCue(dashboardCue({ ...base, pendingHomeworkCount: 0 }));
  assert.match(clean.message, /숙제는 다 확인했어요/);

  const waiting = assertCue(dashboardCue({ ...base, remainingLessonCount: 1, pendingHomeworkCount: 3 }));
  assert.match(waiting.message, /남은 수업 1개/);
  assert.match(waiting.message, /기다리는/);
});

test('회원 목록: 재등록 임박 회원이 있으면 의심 표정으로 배너를 짚는다', () => {
  const cue = assertCue(memberListCue({ memberCount: 6, renewalCount: 2 }));
  assert.equal(cue.scene, 'suspicious');
  assert.equal(cue.tone, 'attention');
  assert.match(cue.message, /2명/);

  const calm = assertCue(memberListCue({ memberCount: 6, renewalCount: 0 }));
  assert.equal(calm.scene, 'cool');
  assert.match(calm.message, /6명/);

  const empty = assertCue(memberListCue({ memberCount: 0, renewalCount: 0 }));
  assert.equal(empty.scene, 'idle');
});

test('숙제 출제: 대기·만드는 중·완료·실패의 표정이 다르다', () => {
  const idle = assertCue(homeworkCue('idle', { exerciseCount: 0 }));
  assert.equal(idle.scene, 'idle');
  assert.match(idle.message, /회원을 고르고/);

  const picked = assertCue(homeworkCue('idle', { exerciseCount: 3 }));
  assert.equal(picked.scene, 'idle');
  assert.match(picked.message, /3개/);

  const loading = assertCue(homeworkCue('loading', { exerciseCount: 2 }));
  assert.equal(loading.scene, 'suspicious');
  assert.match(loading.message, /만드는 중/);

  const ready = assertCue(homeworkCue('ready', { exerciseCount: 2, memberName: '김민수' }));
  assert.equal(ready.scene, 'check');
  assert.match(ready.message, /김민수/);

  const error = assertCue(homeworkCue('error', { exerciseCount: 2 }));
  assert.equal(error.tone, 'attention');
});

test('회원 이름이 없어도 대사가 깨지지 않는다', () => {
  const cue = assertCue(homeworkCue('ready', { exerciseCount: 1, memberName: null }));
  assert.doesNotMatch(cue.message, /null|undefined/);
  assert.match(cue.message, /회원/);
});
