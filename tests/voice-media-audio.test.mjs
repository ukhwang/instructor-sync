import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

/**
 * HTML5 <audio> 채널: iOS 무음 스위치에서 소리가 나는 경로.
 * 브라우저 DOM 은 최소 fake element 로 대신한다.
 */
function fakeElement() {
  return {
    preload: '',
    src: '',
    muted: false,
    paused: true,
    currentTime: 0,
    dataset: {},
    style: {},
    attributes: {},
    playCalls: 0,
    pauseCalls: 0,
    onended: null,
    play() {
      this.playCalls += 1;
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    },
    load() {},
    setAttribute(key, value) {
      this.attributes[key] = value;
    },
    getAttribute(key) {
      return this.attributes[key] ?? null;
    },
  };
}

function installDocument() {
  const created = [];
  const restore = [];
  for (const [key, value] of Object.entries({
    document: {
      createElement(tag) {
        assert.equal(tag, 'audio');
        const element = fakeElement();
        created.push(element);
        return element;
      },
      body: { appendChild() {} },
    },
    window: {},
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    restore.push(() => (previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]));
  }
  return { created, restore };
}

const mediaModule = () => loadModule('lib/voice-coach/media-audio.ts');

test('제스처 안에서 두 채널을 만들고 무음 재생으로 연다', async (t) => {
  const { created, restore } = installDocument();
  t.after(restore);
  const { primeMediaChannels } = mediaModule();

  assert.equal(primeMediaChannels(), true);
  assert.equal(created.length, 2, '카운트·멘트 채널 하나씩');
  assert.ok(created.every((el) => el.playCalls === 1));
  assert.ok(created.every((el) => el.muted === true), '잠금 해제 재생은 무음');

  await Promise.resolve();
  await Promise.resolve();
  assert.ok(created.every((el) => el.paused === true), '잠금 해제 재생은 바로 멈춘다');
  assert.ok(created.every((el) => el.muted === false), '이후 실제 재생은 소리가 난다');
});

test('카운트는 미디어 채널의 WAV 로 재생하고 21 이상은 두 클립을 잇는다', async (t) => {
  const { created, restore } = installDocument();
  t.after(restore);
  const { primeMediaChannels, playCountClips } = mediaModule();
  primeMediaChannels();
  const [, countChannel] = created;

  assert.equal(playCountClips(3), true);
  assert.equal(countChannel.getAttribute('src'), null);
  assert.equal(countChannel.src, '/audio/counts/03.wav');
  assert.equal(countChannel.playCalls, 2, '잠금 해제 + 실제 재생');
  assert.equal(countChannel.muted, false);

  assert.equal(playCountClips(23), true);
  assert.equal(countChannel.src, '/audio/counts/20.wav');
  countChannel.onended();
  assert.equal(countChannel.src, '/audio/counts/03.wav');

  assert.equal(playCountClips(60), false, '클립이 없는 숫자는 폴백');
});

test('고정 안내 멘트는 cue WAV 로 재생하고 새 멘트가 나오면 앞 멘트를 끊는다', async (t) => {
  const { created, restore } = installDocument();
  t.after(restore);
  const { primeMediaChannels, playCueClip, stopCueMedia } = mediaModule();
  primeMediaChannels();
  const [cueChannel] = created;

  assert.equal(playCueClip('반대쪽 오른쪽 준비하세요'), true);
  assert.equal(cueChannel.src, '/audio/cues/prepare-right.wav');

  const pauseCalls = cueChannel.pauseCalls;
  assert.equal(playCueClip('휴식 30초입니다'), true);
  assert.ok(cueChannel.pauseCalls > pauseCalls, '이전 멘트를 멈춘 뒤 재생');
  assert.equal(cueChannel.src, '/audio/cues/rest-30.wav');

  assert.equal(playCueClip('파일에 없는 동적 멘트'), false);

  stopCueMedia();
  assert.equal(cueChannel.paused, true);
});

test('잠금 해제 재생이 끝나기 전에 실제 재생이 시작되면 멈추지 않는다', async (t) => {
  const { created, restore } = installDocument();
  t.after(restore);
  const { primeMediaChannels, playCountClips } = mediaModule();
  primeMediaChannels();
  const [, countChannel] = created;

  playCountClips(1);
  const pauseCalls = countChannel.pauseCalls;
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(countChannel.pauseCalls, pauseCalls, '실제 재생을 잠금 해제 로직이 건드리지 않는다');
  assert.equal(countChannel.muted, false);
});

test('DOM 이 없는 환경(SSR·테스트)에서는 조용히 폴백을 알린다', (t) => {
  // 이 파일의 앞 테스트가 깔아 둔 fake DOM 을 확실히 걷어낸다.
  const previous = ['document', 'window'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  delete globalThis.document;
  delete globalThis.window;
  t.after(() => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    }
  });

  const { primeMediaChannels, playCountClips, playCueClip, hasMediaChannels } = mediaModule();
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(primeMediaChannels(), false);
  assert.equal(playCountClips(1), false);
  assert.equal(playCueClip('휴식 30초입니다'), false);
  assert.equal(hasMediaChannels(), false);
});
