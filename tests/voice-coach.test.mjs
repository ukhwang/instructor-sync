import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const source = 'app/h/[token]/VoiceCoachSession.tsx';
const sameDeps = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const text = (node) => Array.isArray(node) ? node.map(text).join('')
  : node && typeof node === 'object' ? text(node.props?.children) : String(node ?? '');
function find(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((child) => find(child, predicate));
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
}

// Exercise the actual component handlers/effects with deterministic hook commits,
// browser events, and time. Speech and audio remain explicit browser mocks.
function session(t, overrides = {}, audioCtx = null, autoStart = true, extraWindow = {}) {
  let now = 0, nextTimer = 0, cursor = 0, dirty = true, tree, finished = 0, closed = 0;
  const timers = new Map(), slots = [], effects = [], speech = [], listeners = new Map();
  let cancels = 0;
  const browser = {
    setTimeout: (fn, ms) => { const id = ++nextTimer; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    speechSynthesis: { cancel: () => { cancels++; }, speak: (u) => speech.push(u.text) },
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
  };
  Object.assign(browser, typeof extraWindow === 'function' ? extraWindow(speech) : extraWindow);
  // 시작 버튼 뒤 시작 준비(7초, 빠른 시연 5초). 기존 테스트는 준비를 건너뛰고 세트부터 본다.
  const skipGetReady = !browser.keepGetReady;
  const GET_READY_MS = String(browser.location?.search ?? '').includes('quick=1') ? 5000 : 7000;
  const START_LABEL = /세트 시작$|다음 동작 시작$/;
  const doc = {
    visibilityState: 'visible',
    addEventListener: browser.addEventListener,
    removeEventListener: browser.removeEventListener,
  };
  const restoreGlobals = [];
  for (const [key, value] of Object.entries({
    window: browser, document: doc,
    SpeechSynthesisUtterance: class { constructor(value) { this.text = value; } },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    restoreGlobals.push(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const hooks = {
    useState(initial) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, (value) => {
        const next = typeof value === 'function' ? value(slots[index].value) : value;
        if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; }
      }];
    },
    useRef(initial) { const index = cursor++; slots[index] ??= { current: initial }; return slots[index]; },
    useMemo(factory, deps) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value: factory(), deps };
      return slots[index].value;
    },
    useCallback(fn, deps) { return hooks.useMemo(() => fn, deps); },
    useEffect(effect, deps) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) effects.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      });
    },
  };
  const { VoiceCoachSession, unlockAudioFromGesture } = loadModule(source, { react: hooks });
  const props = {
    items: [{ id: 'item', name: 'Bridge', cue: 'Breathe', target_sets: 2,
      target_reps: '2회', seconds_per_rep: 1, rest_seconds: 0, ...overrides }],
    audioCtx, onFinished: () => finished++, onClose: () => closed++,
  };
  function flush() {
    let limit = 30;
    while (dirty) {
      assert.ok(limit-- > 0, 'render must settle');
      dirty = false; cursor = 0;
      tree = VoiceCoachSession(props);
      effects.splice(0).forEach((effect) => effect());
    }
  }
  function unmount() { slots.forEach((slot) => slot?.cleanup?.()); }
  t.after(() => { unmount(); restoreGlobals.forEach((restore) => restore()); });
  flush();
  if (autoStart) {
    const start = find(tree, (n) => n.type === 'button' && text(n) === '1세트 시작')[0];
    assert.ok(start, 'initial set start button exists');
    start.props.onClick();
    flush();
    // 시작 버튼 뒤에는 6초 시작 준비(이름·멘트·셋둘하나)가 있다.
    if (skipGetReady) advanceBy(GET_READY_MS);
  }
  function advanceBy(ms) {
    const end = now + ms;
    while (true) {
      const entry = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!entry) break;
      const [id, timer] = entry;
      now = timer.at; timers.delete(id); timer.fn(); flush();
    }
    now = end;
  }
  return {
    browser, doc, speech, timers, unlockAudioFromGesture,
    get cancels() { return cancels; }, get finished() { return finished; }, get closed() { return closed; },
    get text() { return text(tree); },
    get count() { return text(find(tree, (n) => n.props?.className?.includes('text-7xl'))[0]); },
    click(label) {
      const button = find(tree, (n) => n.type === 'button' && text(n) === label)[0];
      assert.ok(button, `button ${label} exists`);
      if (!button.props.disabled) button.props.onClick();
      flush();
      if (skipGetReady && START_LABEL.test(label) && !button.props.disabled) advanceBy(GET_READY_MS);
    },
    event(name, visibility = doc.visibilityState) {
      doc.visibilityState = visibility;
      listeners.get(name)?.({ type: name });
      flush();
    },
    advance(ms) { advanceBy(ms); },
    async settle() { for (let i = 0; i < 8; i++) { await Promise.resolve(); flush(); } },
    unmount,
  };
}

function audio(state = 'suspended', resume = async () => {}) {
  return { state, resume, currentTime: 0,
    createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  };
}

test('pause immediately cancels queued speech and freezes the count, including navigation', async (t) => {
  const s = session(t);
  const before = s.cancels;
  s.click('일시정지');
  assert.equal(s.cancels, before + 1);
  s.advance(10000);
  assert.equal(s.count, '1 / 2');
  const spoken = s.speech.length;
  s.click('다음 동작');
  assert.equal(s.speech.length, spoken);
  s.click('이어서'); await s.settle();
  assert.equal(s.count, '준비');
  s.click('2세트 시작');
  s.advance(1000);
  assert.equal(s.count, '2 / 2');
});

test('a completed zero-rest set waits for the member to start the next set', (t) => {
  const s = session(t);
  s.advance(2000);
  assert.ok(s.text.includes('세트 2 / 2'));
  assert.equal(s.count, '준비');
  s.click('2세트 시작');
  assert.equal(s.count, '1 / 2');
  assert.ok(!s.speech.some((cue) => cue.includes('휴식')));
});
for (const [rest, expected] of [[2, 2], [undefined, 20]]) {
  test(`rest ${rest} keeps its configured/default duration, then the next set starts by itself (hands-free)`, (t) => {
    const s = session(t, { rest_seconds: rest });
    s.advance(2000);
    assert.equal(s.count, String(expected));
    s.advance(expected * 1000 - 1);
    assert.ok(s.text.includes('쉬는 시간'), 'rest keeps its full duration');
    s.advance(1);
    assert.ok(s.text.includes('세트 2 / 2'));
    assert.equal(s.count, '1 / 2', 'no tap on the ready screen');
    assert.ok(!s.text.includes('2세트 시작'));
  });
}

test('the last seconds of rest count 3, 2, 1 before the next set starts by itself', (t) => {
  const s = session(t, { rest_seconds: 5 });
  const before = s.speech.length; // 시작 준비의 셋·둘·하나는 빼고 본다
  s.advance(2000);
  s.advance(5000);
  assert.deepEqual(s.speech.slice(before).filter((line) => ['3', '2', '1'].includes(line)), ['3', '2', '1']);
  assert.equal(s.count, '1 / 2');
});

test('"바로 할게요" during rest still goes to the ready screen', (t) => {
  const s = session(t, { rest_seconds: 20 });
  s.advance(2000);
  s.click('바로 할게요');
  assert.equal(s.count, '준비');
  s.click('2세트 시작');
  assert.equal(s.count, '1 / 2');
});

test('tempo tier: a known slow corrective move without seconds_per_rep counts every 5 seconds', (t) => {
  const s = session(t, { name: '버드독 (Bird Dog)', target_reps: '3회', seconds_per_rep: undefined, rest_seconds: 0 });
  s.advance(4999);
  assert.equal(s.count, '1 / 3');
  s.advance(1);
  assert.equal(s.count, '2 / 3');
});

test('tempo tier: a saved seconds_per_rep wins over the name tier', (t) => {
  const s = session(t, { name: '버드독 (Bird Dog)', target_reps: '3회', seconds_per_rep: 2, rest_seconds: 0 });
  s.advance(2000);
  assert.equal(s.count, '2 / 3');
});

for (const label of ['1회', '1초']) {
  test(`${label} per-side work waits three seconds before the same set on the right`, (t) => {
    const s = session(t, { target_reps: label, per_side: true });
    s.advance(1000);
    assert.equal(s.count, '3');
    assert.equal(s.speech.at(-1), '반대쪽(오른쪽) 준비하세요');
    const cancels = s.cancels;
    s.advance(2000);
    assert.equal(s.count, '1');
    assert.equal(s.cancels, cancels, 'preparation ticks must not cancel the instruction');
    assert.ok(s.text.includes('오른쪽 준비'));
    s.advance(999);
    assert.ok(s.text.includes('오른쪽 준비'));
    s.advance(1);
    assert.ok(!s.text.includes('오른쪽 준비'));
    assert.ok(s.text.includes('세트 1 / 2 · 오른쪽'));
    s.advance(1000);
    assert.ok(s.text.includes('2세트 시작'));
    s.click('2세트 시작');
    assert.ok(s.text.includes('세트 2 / 2 · 왼쪽'));
  });
}

test('the first set does not tick until the member presses the start control', (t) => {
  const s = session(t, {}, null, false);
  assert.ok(s.text.includes('세트 1 / 2'));
  assert.equal(s.count, '준비');
  s.advance(5000);
  assert.equal(s.count, '준비');
  s.click('1세트 시작');
  assert.equal(s.count, '1 / 2');
});

test('pausing during preparation preserves the remaining countdown', async (t) => {
  const s = session(t, { target_reps: '1회', per_side: true });
  s.advance(2000); s.click('일시정지'); s.advance(10000);
  assert.equal(s.count, '2');
  s.click('이어서'); await s.settle(); s.advance(2000);
  assert.equal(s.count, '1 / 1');
  assert.ok(s.text.includes('오른쪽'));
});

test('resume waits for audio success and blocks duplicate clicks', async (t) => {
  let resolve, calls = 0;
  const ctx = audio('suspended', () => { calls++; return new Promise((r) => { resolve = r; }); });
  const s = session(t, {}, ctx);
  s.event('visibilitychange', 'hidden'); s.event('visibilitychange', 'visible');
  s.click('이어서'); s.click('재개 중…');
  assert.equal(calls, 1);
  s.advance(1000); assert.equal(s.count, '1 / 2');
  ctx.state = 'running'; resolve(); await s.settle();
  assert.ok(!s.text.includes('소리를 재개하지 못했습니다'));
  s.advance(1000); assert.equal(s.count, '2 / 2');
});

for (const failure of ['reject', 'blocked', 'closed', 'missing', 'pending']) {
  test(`audio ${failure} falls back to a visual timer that can finish`, async (t) => {
    const ctx = failure === 'missing' ? null : audio(failure === 'closed' ? 'closed' : 'suspended',
      failure === 'reject' ? async () => { throw new Error('blocked'); }
        : failure === 'pending' ? () => new Promise(() => {}) : async () => {});
    const s = session(t, { target_sets: 1 }, ctx);
    // pagehide must pause even when visibilityState has not changed yet.
    s.event('pagehide'); s.advance(3000); assert.equal(s.count, '1 / 2');
    s.click('이어서');
    if (failure === 'pending') s.advance(2000);
    await s.settle();
    assert.ok(s.text.includes('화면 타이머를 보며 계속 진행하세요'));
    s.advance(2000); assert.equal(s.finished, 1);
  });
}

test('a late audio result cannot resume after another hide or close', async (t) => {
  let resolve;
  const ctx = audio('suspended', () => new Promise((r) => { resolve = r; }));
  const s = session(t, {}, ctx);
  s.event('pagehide'); s.click('이어서');
  s.event('pagehide'); ctx.state = 'running'; resolve(); await s.settle();
  s.advance(5000); assert.equal(s.count, '1 / 2');
  assert.ok(s.text.includes('이어서'));
  ctx.state = 'suspended'; s.click('이어서'); s.click('닫기');
  ctx.state = 'running'; resolve(); await s.settle();
  s.advance(5000); assert.equal(s.count, '1 / 2'); assert.equal(s.closed, 1);
});

test('audio construction failure still allows the coach to open without sound', async (t) => {
  const s = session(t);
  s.browser.AudioContext = class { constructor() { throw new Error('not allowed'); } };
  assert.equal(await s.unlockAudioFromGesture(), null);
});

test('카운트 클립을 받아 두면 말하기 합성 대신 오디오 버퍼로 센다', async (t) => {
  const played = [];
  const ctx = {
    state: 'running', currentTime: 5,
    createBufferSource() { return { buffer: null, connect() {}, start(at) { played.push(at); }, stop() {} }; },
    createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    decodeAudioData(_bytes, done) { done({ duration: 0.4 }); },
  };
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  t.after(() => { globalThis.fetch = previousFetch; });

  const s = session(t, { target_reps: '4회', seconds_per_rep: 3, cue: '코어 잡기, 허리 바닥에 붙이기' }, ctx);
  await s.settle(); await s.settle();

  assert.ok(s.text.includes('카운트 준비됨'), '카운트 클립 준비 상태가 화면에 보인다');
  // (시작 준비의 셋·둘·하나 안내는 카운트가 아니다)
  const spokenBefore = s.speech.length;

  s.advance(3000);
  assert.deepEqual(s.speech.slice(spokenBefore).filter((line) => ['하나', '둘', '셋', '넷'].includes(line)), [],
    '준비된 카운트는 말하기 합성으로 나가지 않는다');
  assert.equal(s.count, '2 / 4');
  assert.ok(played.length >= 1, '카운트는 AudioBufferSource 로 재생된다');
  assert.equal(played.every((at) => typeof at === 'number'), true);

  // 첫 멘트는 시작 준비에서, 절반 지점(2회)에는 다음 멘트가 숫자(약 0.5초) 뒤 1.1초에 배지 + 음성으로 나간다.
  assert.equal(s.speech.filter((line) => line === '코어 잡기').length, 1);
  assert.equal(s.speech.filter((line) => line === '허리 바닥에 붙이기').length, 0);
  s.advance(1100);
  assert.equal(s.speech.filter((line) => line === '허리 바닥에 붙이기').length, 1);
});

test('코칭 멘트는 일시정지하면 예약이 취소되어 말하지 않는다', async (t) => {
  const s = session(t, { target_reps: '4회', seconds_per_rep: 3, cue: '코어 잡기, 허리 바닥에 붙이기' }, null);
  s.advance(3000); // 2회 = 절반 지점 코칭
  s.click('일시정지');
  s.advance(3000);
  assert.equal(s.speech.filter((line) => line === '허리 바닥에 붙이기').length, 0);
});


// ───────── 실험 모드 (산종설): 음성 로그 · 음성 끔 · 수행 기록 · 설문 ─────────

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function experimentWindow(search, storage) {
  return (speech) => ({
    location: { search },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) KAKAOTALK 10.0' },
    localStorage: storage,
    // 말하기 합성이 바로 소리를 낸다고 가정(onstart 즉시)
    speechSynthesis: { cancel() {}, speak: (u) => { speech.push(u.text); u.onstart?.(); } },
  });
}

function readRows(storage) {
  return JSON.parse(storage.getItem('voice-log-v1') ?? '[]');
}

test('실험 모드가 아니면 기록도 종료 화면도 없다', (t) => {
  const storage = memoryStorage();
  const s = session(t, {}, null, true, experimentWindow('', storage));
  s.advance(10000);
  s.click('2세트 시작');
  s.advance(10000);
  assert.equal(s.finished, 1);
  assert.deepEqual(readRows(storage), []);
  assert.ok(!s.text.includes('시험 모드'));
});

test('실험 모드(음성 켬): 카운트 지연 기록, 세트 끝은 타이머(auto_timer), 끝나면 설문 화면', (t) => {
  const storage = memoryStorage();
  const s = session(t, {}, null, true, experimentWindow('?exp=1&out=speaker&cond=e2e', storage));
  assert.ok(s.text.includes('시험 모드 · 음성 켬'));
  s.advance(10000);
  s.click('2세트 시작');
  s.advance(10000);
  assert.equal(s.finished, 0, '설문 화면이 먼저 뜬다');
  const rows = readRows(storage);
  const counts = rows.filter((r) => r.type === 'count');
  // 동작 소개는 시작 준비에서 끝나므로 1세트도 '하나'부터 센다.
  assert.deepEqual(counts.map((r) => r.count_index), [1, 2, 1, 2]);
  assert.ok(counts.every((r) => r.success === true && r.source === 'tts' && r.played_count === 1), JSON.stringify(counts));
  // 지연은 실제 performance.now() 기준 — 합성이 즉시 시작하므로 거의 0
  assert.ok(counts.every((r) => r.latency_ms >= 0 && r.latency_ms < 100));
  assert.deepEqual(counts.map((r) => r.is_last), [false, true, false, true]);
  assert.ok(counts.every((r) => r.condition.includes('voice=on') && r.condition.includes('tag=e2e')));
  const sets = rows.filter((r) => r.perf_kind === 'set');
  assert.equal(sets.length, 2);
  assert.ok(sets.every((r) => r.completed === true && r.end_mode === 'auto_timer' && r.planned_reps === 2));
  const sessionRow = rows.find((r) => r.perf_kind === 'session');
  assert.equal(sessionRow.sets_completed, 2);
  assert.equal(sessionRow.sets_planned, 2);
  assert.ok(rows.some((r) => r.type === 'cue'));
});

test('실험 모드(음성 끔): 구령·안내 음성은 안 나고 화면 숫자와 수행 기록은 그대로', async (t) => {
  const storage = memoryStorage();
  const s = session(t, {}, null, true, experimentWindow('?voice=off', storage));
  assert.ok(s.text.includes('시험 모드 · 음성 끔'));
  s.advance(1000);
  assert.equal(s.count, '2 / 2');
  s.advance(10000);
  s.click('2세트 시작');
  s.click('일시정지');
  s.click('이어서'); await s.settle();
  s.advance(10000);
  assert.deepEqual(s.speech, [], '말하기 합성 호출 없음');
  const rows = readRows(storage);
  assert.equal(rows.filter((r) => r.type === 'count' || r.type === 'cue').length, 0);
  const sets = rows.filter((r) => r.perf_kind === 'set');
  assert.equal(sets.length, 2);
  assert.ok(sets.every((r) => r.voice === 'off'));
  assert.equal(sets[1].pause_count, 1);
});

test('실험 모드: 중간에 끝내면 abandoned_at_rep 를 남기고, 닫아도 CSV 화면이 뜬다', (t) => {
  const storage = memoryStorage();
  const s = session(t, {}, null, true, experimentWindow('?exp=1', storage));
  s.advance(1000);
  s.click('닫기');
  assert.equal(s.closed, 0, '닫기 전에 기록 화면');
  const rows = readRows(storage);
  const set = rows.find((r) => r.perf_kind === 'set');
  assert.equal(set.completed, false);
  assert.equal(set.end_mode, 'close');
  assert.equal(set.abandoned_at_rep, 2);
  assert.equal(rows.find((r) => r.perf_kind === 'session').end_mode, 'closed');
});

test('빠른 시연(quick=1): 휴식 5초 · 반복 3회, 템포는 그대로, 기록은 실험 기록과 따로', (t) => {
  const storage = memoryStorage();
  storage.setItem('voice-log-v1', JSON.stringify([{ event_id: 'keep', session_id: 'old' }]));
  const s = session(t, { target_reps: '10회', seconds_per_rep: 1, rest_seconds: 30 }, null, true,
    experimentWindow('?exp=1&voice=on&quick=1', storage));
  assert.ok(s.text.includes('빠른 시연'));
  assert.ok(s.text.includes('1 / 3'), '반복 3회로 줄어든다');
  s.advance(2000);
  assert.equal(s.count, '3 / 3');
  s.advance(1000);
  assert.equal(s.count, '5', '휴식 5초');
  s.advance(5000);
  assert.equal(s.count, '1 / 3', '휴식 뒤 자동으로 다음 세트');
  s.advance(3000);
  assert.equal(s.finished, 0, '설문·CSV 화면이 먼저 뜬다');
  const experimentRows = readRows(storage);
  assert.deepEqual(experimentRows.map((r) => r.event_id), ['keep'], '실험 기록은 그대로');
  const quickRows = JSON.parse(storage.getItem('voice-log-v1-quick') ?? '[]');
  const sets = quickRows.filter((r) => r.perf_kind === 'set');
  assert.equal(sets.length, 2);
  assert.ok(sets.every((r) => r.planned_reps === 3 && r.completed === true));
  assert.ok(quickRows.every((r) => r.condition.includes(';quick=1')));
});

test('quick 없이 같은 링크(exp=1)는 휴식·반복이 그대로이고 조건 문자열에 quick 이 없다', (t) => {
  const storage = memoryStorage();
  const s = session(t, { target_reps: '10회', seconds_per_rep: 1, rest_seconds: 30 }, null, true,
    experimentWindow('?exp=1&voice=on', storage));
  assert.ok(!s.text.includes('빠른 시연'));
  assert.ok(s.text.includes('1 / 10'));
  s.advance(10000);
  assert.equal(s.count, '30');
  const rows = readRows(storage);
  assert.ok(rows.length > 0 && rows.every((r) => !r.condition.includes('quick')));
  assert.equal(storage.getItem('voice-log-v1-quick'), null);
});

test('원장이 고른 운동(pick=…): 기록은 실험 기록과 따로, 조건에 고른 운동 목록이 남는다', (t) => {
  const storage = memoryStorage();
  storage.setItem('voice-log-v1', JSON.stringify([{ event_id: 'keep', session_id: 'old' }]));
  const search = `?${new URLSearchParams({ exp: '1', voice: 'on', pick: '플랭크~1~3회' })}`;
  const s = session(t, { target_reps: '3회', seconds_per_rep: 1, rest_seconds: 0 }, null, true,
    experimentWindow(search, storage));
  assert.ok(s.text.includes('원장이 고른 운동'));
  s.advance(4000);
  assert.deepEqual(readRows(storage).map((r) => r.event_id), ['keep'], '실험 기록은 그대로');
  const rows = JSON.parse(storage.getItem('voice-log-v1-pick') ?? '[]');
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => r.condition.includes(';pick=플랭크1x3회;')));
  assert.equal(storage.getItem('voice-log-v1-quick'), null);
});

test('시작 버튼 뒤 7초 시작 준비: 동작 이름 → 셋·둘·하나 → 그다음 "하나"부터 센다', (t) => {
  const s = session(t, { name: '버드독 (Bird Dog)', cue: '복압 유지', target_reps: '3회', seconds_per_rep: 5, rest_seconds: 0 },
    null, true, { keepGetReady: true });
  assert.ok(s.text.includes('시작 준비'));
  assert.equal(s.count, '7');
  assert.equal(s.speech[0], '버드독', '괄호 영문은 빼고 이름부터 말한다');
  s.advance(6999);
  assert.ok(s.text.includes('시작 준비'), '7초가 지나기 전에는 운동이 시작되지 않는다');
  assert.deepEqual(s.speech.filter((line) => ['3', '2', '1'].includes(line)), ['3', '2', '1']);
  s.advance(1);
  assert.equal(s.count, '1 / 3');
});

test('버티기: 매초 지난 초를 센다(남은 시간 안내 대신)', (t) => {
  const s = session(t, { name: '햄스트링 스트레칭', target_reps: '5초', rest_seconds: 0 });
  const before = s.speech.length;
  s.advance(5000);
  assert.deepEqual(s.speech.slice(before).filter((line) => ['하나', '둘', '셋', '넷', '다섯'].includes(line)),
    ['하나', '둘', '셋', '넷', '다섯']);
  assert.ok(!s.speech.some((line) => /남았습니다/.test(line)));
});
