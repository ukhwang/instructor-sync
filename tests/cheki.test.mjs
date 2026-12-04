import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './load-module.mjs';

const { SCENES, CHEKI_FPS } = loadModule('lib/cheki/scenes.ts');
const { buildLayers, renderFrame, outputSize, STAGE_W, STAGE_H } = loadModule('lib/cheki/engine.ts');
const { CHEKI_SCENES, ChekiPropsSchema } = loadModule('lib/cheki/types.ts');
const { sceneForEvent, seededUnit, ChekiEventSchema } = loadModule('lib/cheki/triggers.ts');

const fakeImage = (scale) => {
  const { width, height } = outputSize(scale);
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
};

test('모든 장면이 등록돼 있고 대기 구간이 장면 안에 있다', () => {
  assert.deepEqual(Object.keys(SCENES).sort(), [...CHEKI_SCENES].sort());
  for (const [key, def] of Object.entries(SCENES)) {
    assert.ok(def.length > 0, key);
    assert.ok(def.holdFrom >= 0 && def.holdFrom < def.length, `${key} holdFrom`);
  }
  assert.equal(CHEKI_FPS, 7);
});

test('모든 장면의 모든 프레임이 예외 없이 그려진다', () => {
  for (const [key, def] of Object.entries(SCENES)) {
    for (let t = 0; t < def.length; t++) {
      const state = def.frame(t);
      const layers = buildLayers(state);
      assert.equal(layers.ch.length, STAGE_W * STAGE_H);
      const img = fakeImage(2);
      renderFrame(state, layers, img, 2);
      let opaque = 0;
      for (let i = 3; i < img.data.length; i += 4) if (img.data[i] === 255) opaque++;
      assert.ok(opaque > 100, `${key}@${t} 캐릭터가 보여야 한다`);
    }
  }
});

test('시그니처 눈썹: 오른쪽 눈썹이 왼쪽보다 높다 (기본 자세)', () => {
  const layers = buildLayers(SCENES.idle.frame(1));
  const rowsOf = (x0, x1) => {
    const rows = [];
    for (let y = 0; y < STAGE_H; y++) for (let x = x0; x <= x1; x++) if (layers.ch[y * STAGE_W + x] === '#000000') rows.push(y);
    return rows;
  };
  // 스테이지 여백(4) 포함 좌표: 왼쪽 눈썹 x 11~13, 오른쪽 x 17~19
  assert.ok(Math.min(...rowsOf(17, 19)) < Math.min(...rowsOf(11, 13)));
});

test('번쩍임 프레임만 배경을 칠하고 나머지는 투명하다', () => {
  const flash = SCENES.redCard.frame(11);
  const img = fakeImage(2);
  renderFrame(flash, buildLayers(flash), img, 2);
  assert.equal(img.data[3], 255);
  const calm = SCENES.idle.frame(0);
  const img2 = fakeImage(2);
  renderFrame(calm, buildLayers(calm), img2, 2);
  assert.equal(img2.data[3], 0);
});

test('이벤트 → 장면 규칙', () => {
  assert.equal(sceneForEvent({ type: 'workoutStart' }), 'whistle');
  assert.equal(sceneForEvent({ type: 'painSelected' }), 'bandage');
  assert.equal(sceneForEvent({ type: 'postpone' }), 'alarm');
  assert.equal(sceneForEvent({ type: 'streak', days: 2 }), null);
  assert.equal(sceneForEvent({ type: 'streak', days: 3 }), 'cool');
  assert.equal(sceneForEvent({ type: 'missed', count: 1 }), null);
  assert.equal(sceneForEvent({ type: 'missed', count: 2 }), 'redCard');
  const a = sceneForEvent({ type: 'submitDone', seed: 'hw-1' });
  assert.equal(sceneForEvent({ type: 'submitDone', seed: 'hw-1' }), a, '같은 숙제는 같은 장면');
  assert.ok(['check', 'suspicious'].includes(a));
});

test('완료 장면 분포: 의심은 대략 4번에 1번', () => {
  let sus = 0;
  for (let i = 0; i < 2000; i++) if (seededUnit(`hw-${i}`) < 0.25) sus++;
  assert.ok(sus > 400 && sus < 600, String(sus));
});

test('입력 검증: 정수 scale 과 유한 반복만 허용', () => {
  assert.equal(ChekiPropsSchema.safeParse({ scene: 'check', scale: 2.5 }).success, false);
  assert.equal(ChekiPropsSchema.safeParse({ scene: 'nope' }).success, false);
  assert.equal(ChekiPropsSchema.parse({ scene: 'check' }).holdLoops, 2);
  assert.equal(ChekiEventSchema.safeParse({ type: 'submitDone', seed: '' }).success, false);
});
