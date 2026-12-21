import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const {
  CUE_AUDIO_BASE,
  CUE_CLIPS,
  cueClipKey,
  cueAudioUrl,
  normalizeCueText,
  loadCueAudio,
  playCueAudio,
} = loadModule('lib/voice-coach/cue-audio.ts');

const root = fileURLToPath(new URL('../', import.meta.url));
const buffer = (duration) => ({ duration });

function audioCtx(state = 'running') {
  return {
    state,
    currentTime: 3.5,
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start(at) {
          this.startedAt = at;
        },
      };
    },
    decodeAudioData(_bytes, onDone) {
      onDone(buffer(0.9));
    },
  };
}

test('고정 멘트 문장이 파일 키로 정규화된다', () => {
  assert.equal(CUE_AUDIO_BASE, '/audio/cues');
  assert.equal(normalizeCueText('  반대쪽(오른쪽)  준비하세요. '), '반대쪽 오른쪽 준비하세요');
  assert.equal(cueClipKey('반대쪽(오른쪽) 준비하세요'), 'prepare-right');
  assert.equal(cueClipKey('휴식 30초입니다.'), 'rest-30');
  assert.equal(cueClipKey('자세 유지'), 'cue-posture');
  assert.equal(cueClipKey('천천히 호흡'), 'cue-breath');
  assert.equal(cueClipKey('3'), 'countdown-3');
  assert.equal(cueClipKey('원장님이 고른 동적 멘트'), null);
  assert.equal(cueAudioUrl('rest-30'), '/audio/cues/rest-30.wav');
});

test('고정 멘트 wav 파일이 실제로 배치되어 있다', () => {
  assert.ok(CUE_CLIPS.length >= 12);
  for (const clip of CUE_CLIPS) {
    const file = path.join(root, 'public', 'audio', 'cues', `${clip.key}.wav`);
    assert.ok(existsSync(file), `${clip.key}.wav 가 없다`);
  }
});

test('고정 멘트 클립을 받아 디코딩한다 (실패한 클립은 건너뛴다)', async () => {
  const requested = [];
  const bank = await loadCueAudio(audioCtx(), {
    fetchImpl: async (url) => {
      requested.push(url);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    },
  });
  assert.equal(bank.size, CUE_CLIPS.length);
  assert.equal(requested.length, CUE_CLIPS.length);
  assert.equal(bank.get('rest-30').duration, 0.9);

  const offline = await loadCueAudio(audioCtx(), {
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(offline.size, 0);
});

test('고정 멘트는 오디오 클록 현재 시각에 바로 재생하고, 없으면 null 로 폴백한다', () => {
  const ctx = audioCtx();
  const bank = new Map([['rest-20', buffer(1.2)]]);
  const sources = playCueAudio(ctx, bank, '휴식 20초입니다.');
  assert.equal(sources.length, 1);
  assert.equal(sources[0].buffer.duration, 1.2);
  assert.equal(sources[0].startedAt, 3.5);

  assert.equal(playCueAudio(ctx, bank, '휴식 30초입니다.'), null, '클립이 없으면 폴백');
  assert.equal(playCueAudio(ctx, bank, '동적 멘트'), null);
  assert.equal(playCueAudio(null, bank, '휴식 20초입니다.'), null);
  assert.equal(playCueAudio(ctx, new Map(), '휴식 20초입니다.'), null);
});

test('Melo 문장 클립: 동작 이름(영문 괄호 뗌)·다음 동작·남은 시간·코칭 태그를 파일로 찾는다', () => {
  const { spokenExerciseName, nextExerciseCueText, remainingCueText } = loadModule('lib/voice-coach/cue-audio.ts');
  assert.equal(spokenExerciseName('버드독 (Bird Dog)'), '버드독');
  assert.equal(nextExerciseCueText('데드버그 (Dead Bug)'), '다음은 데드버그입니다');
  for (const text of ['버드독', '글루트 브릿지', '데드버그', '다음은 버드독입니다', '다음은 글루트 브릿지입니다', '허리 바닥 밀착', '복압 유지']) {
    assert.ok(cueClipKey(text), `클립 없음: ${text}`);
  }
  assert.equal(cueClipKey(remainingCueText(10)), 'left-10');
  assert.equal(cueClipKey('휴식 5초입니다.'), 'rest-5');
});

test('Melo 문장 클립 wav 파일이 실제로 배치되어 있다', () => {
  const { PHRASE_CLIPS } = loadModule('lib/voice-coach/phrase-clips.ts');
  const keys = Object.values(PHRASE_CLIPS);
  assert.ok(keys.length > 100);
  for (const key of keys) assert.ok(existsSync(path.join(root, 'public/audio/cues', `${key}.wav`)), key);
});
