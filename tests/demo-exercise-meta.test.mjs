import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const meta = loadModule('lib/exercises/demo-exercise-meta.ts');

test('템포 3티어: 교정·코어 5초, 일반 근력 3초, 빠른 반복 1.5초', () => {
  assert.deepEqual({ ...meta.TEMPO_TIER_SECONDS }, { slow: 5, normal: 4, fast: 1.5 });
  assert.equal(meta.tempoSecondsForExercise('버드독 (Bird Dog)'), 5);
  assert.equal(meta.tempoSecondsForExercise('Bird Dog'), 5);
  assert.equal(meta.tempoSecondsForExercise('데드버그'), 5);
  assert.equal(meta.tempoSecondsForExercise('덤벨 고블릿스쿼트'), 4);
  assert.equal(meta.tempoSecondsForExercise('마운틴 클라이머'), 1.5);
  assert.equal(meta.tempoSecondsForExercise('처음 보는 동작'), null);
});

test('데모 동작마다 주동근이 있고, 표준 DB 출처는 id 를 남긴다', () => {
  for (const item of meta.DEMO_EXERCISE_META) {
    assert.ok(item.primary.length > 0, item.name);
    if (item.source.kind === 'free-exercise-db') assert.ok(item.source.id, item.name);
  }
  for (const tier of meta.TEMPO_TIERS) assert.ok(meta.demoTempoSamples(tier, 2).length > 0, tier);
});
