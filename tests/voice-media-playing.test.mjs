import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

/** `playing` 이벤트를 흉내 내는 fake <audio> */
function fakeElement() {
  const listeners = new Map();
  return {
    preload: '', src: '', muted: false, currentTime: 0, dataset: {}, style: {}, onended: null,
    playCalls: 0,
    play() { this.playCalls += 1; return Promise.resolve(); },
    pause() {},
    load() {},
    setAttribute() {},
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    fire(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn(); },
    count(type) { return listeners.get(type)?.size ?? 0; },
  };
}

function withDom(fn) {
  const created = [];
  const prev = { document: globalThis.document, window: globalThis.window };
  globalThis.document = { createElement: () => { const el = fakeElement(); created.push(el); return el; }, body: { appendChild() {} } };
  globalThis.window = {};
  try {
    return fn(created);
  } finally {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
  }
}

test('onPlaying: 카운트 클립이 실제로 소리를 내기 시작할 때 불린다, 다음 카운트에서 떨어진다', () => withDom(() => {
  const media = loadModule('lib/voice-coach/media-audio.ts');
  media.__resetMediaChannelsForTest();
  const calls = [];
  assert.equal(media.playCountClips(3, { onPlaying: () => calls.push(3) }), true);
  const channel = media.ensureCountChannel();
  const el = channel.element;
  assert.equal(el.count('playing'), 1);
  el.fire('playing');
  assert.deepEqual(calls, [3]);
  // 다음 카운트는 이전 리스너를 떼고 새로 붙인다.
  media.playCountClips(4, { onPlaying: () => calls.push(4) });
  assert.equal(el.count('playing'), 1);
  el.fire('playing');
  assert.deepEqual(calls, [3, 4]);
  // 멈추면 떨어진다.
  media.stopCountMedia();
  assert.equal(el.count('playing'), 0);
  media.__resetMediaChannelsForTest();
}));

test('onPlaying: 21 이상은 첫 클립(십 단위)만 잰다', () => withDom(() => {
  const media = loadModule('lib/voice-coach/media-audio.ts');
  media.__resetMediaChannelsForTest();
  const calls = [];
  media.playCountClips(23, { onPlaying: () => calls.push('x') });
  const el = media.ensureCountChannel().element;
  el.fire('playing');
  el.onended(); // 십 단위 끝 → 일 단위 클립
  assert.equal(el.count('playing'), 0);
  el.fire('playing');
  assert.deepEqual(calls, ['x']);
  media.__resetMediaChannelsForTest();
}));

test('onPlaying 이 없으면 리스너를 붙이지 않고 재생 동작은 같다', () => withDom(() => {
  const media = loadModule('lib/voice-coach/media-audio.ts');
  media.__resetMediaChannelsForTest();
  media.playCueClip('반대쪽(오른쪽) 준비하세요');
  const el = media.ensureCueChannel().element;
  assert.equal(el.count('playing'), 0);
  assert.equal(el.playCalls, 1);
  media.__resetMediaChannelsForTest();
}));
