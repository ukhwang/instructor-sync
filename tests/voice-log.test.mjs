import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const log = loadModule('lib/voice-coach/voice-log.ts');

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

/** 시계·타이머를 손으로 돌리는 테스트 환경 */
function harness(configOverrides = {}) {
  let clock = 1000;
  const timers = [];
  const storage = memoryStorage();
  const config = {
    ...log.readVoiceExperimentConfig('?exp=1&out=speaker', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) KAKAOTALK 10.0'),
    ...configOverrides,
  };
  const logger = log.createVoiceLogger(config, {
    storage,
    now: () => clock,
    isoNow: () => new Date(Date.UTC(2026, 11, 20, 0, 0, 0) + clock).toISOString(),
    setTimer: (fn, ms) => {
      const handle = { at: clock + ms, fn, cleared: false };
      timers.push(handle);
      return handle;
    },
    clearTimer: (handle) => {
      if (handle) handle.cleared = true;
    },
    randomId: () => 'abc',
  });
  const advance = (ms) => {
    clock += ms;
    for (const handle of timers) {
      if (!handle.cleared && !handle.fired && handle.at <= clock) {
        handle.fired = true;
        handle.fn();
      }
    }
  };
  const rows = () => log.readVoiceLog(storage);
  return { logger, storage, advance, rows };
}

const where = { itemIndex: 0, setIndex: 0, itemSet: 0, side: 'none', source: 'media' };

test('URL 실험 파라미터: 없으면 꺼짐, voice=off·forceTts·out·cond 를 읽는다', () => {
  const off = log.readVoiceExperimentConfig('', 'Mozilla/5.0');
  assert.equal(off.enabled, false);
  assert.equal(off.voice, 'on');

  const cfg = log.readVoiceExperimentConfig(
    '?voice=off&forceTts=1&out=bt&cond=kakao-bt<script>',
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 KAKAOTALK 10.4',
  );
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.voice, 'off');
  assert.equal(cfg.forceTts, true);
  assert.equal(cfg.output, 'bluetooth');
  assert.equal(cfg.tag, 'kakao-btscript');
  assert.equal(cfg.browser, 'kakaotalk');
  assert.equal(cfg.os, 'android');
  assert.match(log.conditionLabel(cfg), /browser=kakaotalk;os=android;out=bluetooth;audio=tts;voice=off;beep=on;tag=/);
});

test('브라우저 감지: 사파리·크롬(iOS)·삼성', () => {
  assert.equal(log.detectBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'), 'safari');
  assert.equal(log.detectBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1'), 'chrome');
  assert.equal(log.detectBrowser('Mozilla/5.0 (Linux; Android 14) SamsungBrowser/24.0 Chrome/117 Mobile Safari/537.36'), 'samsung');
});

test('지연 = played_at - requested_at, 재생 시작 기준으로 한 번만 마감', () => {
  const { logger, advance, rows } = harness();
  const h = logger.request({ ...where, type: 'count', countIndex: 2 });
  advance(120);
  h.played('media', { outputLatency: 0.045, state: 'running' });
  const [row] = rows();
  assert.equal(row.type, 'count');
  assert.equal(row.success, true);
  assert.equal(row.latency_ms, 120);
  assert.equal(row.source, 'media');
  assert.equal(row.played_count, 1);
  assert.equal(row.output_latency_ms, 45);
  assert.equal(row.ctx_state, 'running');
  assert.equal(row.voice, 'on');
  assert.equal(row.browser, 'kakaotalk');
  // 3초가 지나도 이미 마감된 요청은 timeout 으로 바뀌지 않는다.
  advance(5000);
  assert.equal(rows()[0].success, true);
});

test('누락: 3초 안에 소리가 안 나면 timeout', () => {
  const { logger, advance, rows } = harness();
  logger.request({ ...where, type: 'count', countIndex: 3 });
  advance(2999);
  assert.equal(rows().length, 0);
  advance(1);
  const [row] = rows();
  assert.equal(row.success, false);
  assert.equal(row.fail_reason, 'timeout');
  assert.equal(row.latency_ms, null);
});

test('폴백: media 거부 → tts, requested_at 유지하고 source=tts', () => {
  const { logger, advance, rows } = harness();
  const h = logger.request({ ...where, type: 'count', countIndex: 4 });
  advance(30);
  h.fallback('buffer');
  h.fallback('tts');
  advance(400);
  h.played('tts');
  const [row] = rows();
  assert.equal(row.source, 'tts');
  assert.equal(row.latency_ms, 430);
  assert.equal(row.requested_at, 1000);
});

test('중복: 같은 블록·카운트 재요청, 또는 요청 1번에 소리가 두 번', () => {
  const { logger, advance, rows } = harness();
  const a = logger.request({ ...where, type: 'count', countIndex: 5 });
  a.played('media');
  a.played('buffer'); // 같은 요청인데 소리가 또 났다
  const b = logger.request({ ...where, type: 'count', countIndex: 5 });
  advance(10);
  b.played('media');
  // 다른 쪽(오른쪽)은 같은 숫자여도 중복이 아니다.
  const c = logger.request({ ...where, side: 'right', type: 'count', countIndex: 5 });
  c.played('media');
  const list = rows();
  assert.equal(list[0].played_count, 2);
  assert.equal(list[0].latency_ms, 0, '두 번째 재생은 지연을 바꾸지 않는다');
  assert.equal(list[1].dup_request, true);
  assert.equal(list[2].dup_request, false);
  const summary = log.summarizeVoiceLog(list);
  assert.equal(summary.overall.duplicates, 2);
});

test('일시정지 취소와 TTS 오류는 canceled/error 로 마감', () => {
  const { logger, rows } = harness();
  const a = logger.request({ ...where, type: 'count', countIndex: 6 });
  logger.cancelPending();
  a.played('media'); // 마감 뒤 늦게 소리 → 횟수만 갱신
  const b = logger.request({ ...where, type: 'count', countIndex: 7 });
  b.failed('error');
  const list = rows();
  assert.equal(list[0].fail_reason, 'canceled');
  assert.equal(list[0].played_count, 1);
  assert.equal(list[0].success, false);
  assert.equal(list[1].fail_reason, 'error');
});

test('perf: 세트 시작·끝, 시작까지 걸린 시간, 멈춤, 중간 종료', () => {
  const { logger, advance, rows } = harness();
  logger.readyShown();
  advance(1500);
  const index = logger.setStarted({ itemIndex: 0, itemSet: 0, side: 'none', effortKind: 'reps', plannedReps: 10 });
  assert.equal(index, 0);
  advance(4000);
  logger.pause();
  advance(2000);
  logger.resume();
  advance(4000);
  logger.setEnded('auto_timer', true, null);

  logger.readyShown();
  advance(500);
  logger.setStarted({ itemIndex: 0, itemSet: 1, side: 'none', effortKind: 'reps', plannedReps: 10 });
  advance(3000);
  logger.setEnded('finish_button', false, 4);
  logger.sessionEnded('finished', 1, 3);
  logger.survey({ q1: 5, q2: 4, q3: 9 });

  const list = rows();
  const sets = list.filter((r) => r.perf_kind === 'set');
  assert.equal(sets.length, 2);
  assert.equal(sets[0].start_wait_ms, 1500);
  assert.equal(sets[0].set_duration_ms, 10000);
  assert.equal(sets[0].paused_ms, 2000);
  assert.equal(sets[0].pause_count, 1);
  assert.equal(sets[0].completed, true);
  assert.equal(sets[0].end_mode, 'auto_timer');
  assert.equal(sets[0].abandoned_at_rep, null);
  assert.equal(sets[1].set_index, 1);
  assert.equal(sets[1].completed, false);
  assert.equal(sets[1].abandoned_at_rep, 4);
  const session = list.find((r) => r.perf_kind === 'session');
  assert.equal(session.sets_completed, 1);
  assert.equal(session.sets_planned, 3);
  assert.equal(session.completed, true);
  const survey = list.find((r) => r.type === 'survey');
  assert.deepEqual([survey.q1, survey.q2, survey.q3, survey.skipped], [5, 4, null, false]);
});

test('설문 건너뛰기는 skipped=true', () => {
  const { logger, rows } = harness();
  logger.survey(null);
  assert.equal(rows()[0].skipped, true);
});

test('저장소: 최대 2000행, 깨진 값·쓰기 실패에도 멈추지 않는다', () => {
  const storage = memoryStorage();
  storage.setItem(log.VOICE_LOG_STORAGE_KEY, '{not json');
  assert.deepEqual(log.readVoiceLog(storage), []);
  const row = { event_id: 'x', session_id: 's' };
  for (let i = 0; i < 2005; i += 1) log.upsertVoiceLogRow({ ...row, event_id: `e${i}` }, storage);
  const rows = log.readVoiceLog(storage);
  assert.equal(rows.length, 2000);
  assert.equal(rows[0].event_id, 'e5');
  const broken = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  assert.equal(log.upsertVoiceLogRow(row, broken), false);
  assert.deepEqual(log.readVoiceLog(null), []);
  log.clearVoiceLog(storage);
  assert.deepEqual(log.readVoiceLog(storage), []);
});

test('CSV: 고정 머리줄, 쉼표·따옴표 이스케이프, null 은 빈칸', () => {
  const { logger, rows } = harness();
  const h = logger.request({ ...where, type: 'cue', text: '천천히, "숨" 쉬세요' });
  h.played('media');
  const csv = log.voiceLogToCsv(rows());
  const [header, line] = csv.split('\n');
  assert.equal(header.split(',').length, log.VOICE_LOG_COLUMNS.length);
  assert.ok(header.startsWith('event_id,session_id,type,condition,voice'));
  assert.ok(line.includes('"천천히, ""숨"" 쉬세요"'));
  assert.ok(line.includes(',cue,'));
});

test('summarizeVoiceLog: count 만 집계, 조건별, 음성 켬/끔별 수행·설문', () => {
  const on = harness();
  const off = harness({ voice: 'off' });
  // 음성 켬: 카운트 4개 (지연 100, 200, 300, 누락 1) + cue 1개(집계 제외)
  [100, 200, 300].forEach((ms, i) => {
    const h = on.logger.request({ ...where, type: 'count', countIndex: i + 2 });
    on.advance(ms);
    h.played('media');
  });
  on.logger.request({ ...where, type: 'count', countIndex: 9 });
  on.advance(3000);
  const cue = on.logger.request({ ...where, type: 'cue', text: '휴식' });
  cue.played('media');
  on.logger.setStarted({ itemIndex: 0, itemSet: 0, side: 'none', effortKind: 'reps', plannedReps: 10 });
  on.advance(30000);
  on.logger.setEnded('auto_timer', true, null);
  on.logger.survey({ q1: 4, q2: 5, q3: 4 });

  off.logger.setStarted({ itemIndex: 0, itemSet: 0, side: 'none', effortKind: 'reps', plannedReps: 10 });
  off.advance(10000);
  off.logger.setEnded('next_button', false, 3);
  off.logger.survey({ q1: 2, q2: 2, q3: 3 });

  const rows = [...on.rows(), ...off.rows()];
  const summary = log.summarizeVoiceLog(rows);
  assert.equal(summary.overall.requests, 4);
  assert.equal(summary.overall.success, 3);
  assert.equal(summary.overall.missing, 1);
  assert.equal(summary.overall.latency.mean, 200);
  assert.equal(summary.overall.latency.median, 200);
  assert.equal(summary.overall.latency.p95, 300);
  assert.equal(summary.overall.latency.max, 300);
  assert.equal(summary.byCondition.length, 1);

  const voiceOn = summary.byVoice.find((m) => m.voice === 'on');
  const voiceOff = summary.byVoice.find((m) => m.voice === 'off');
  assert.equal(voiceOn.completionRate, 1);
  assert.equal(voiceOn.autoTimerEnds, 1);
  assert.equal(voiceOn.q2Mean, 5);
  assert.equal(voiceOff.completionRate, 0);
  assert.equal(voiceOff.q1Mean, 2);
  const text = log.formatVoiceLogSummary(summary);
  assert.match(text, /카운트 4건/);
  assert.match(text, /음성 끔/);
});

test('빠른 시연 quick=1: 실험을 켜지 않고, 조건 문자열에 표시하고, 저장 키를 따로 쓴다', () => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) KAKAOTALK 10.0';
  assert.equal(log.readVoiceExperimentConfig('?quick=1', ua).enabled, false, 'quick 만으로는 실험 모드가 아니다');
  const quick = log.readVoiceExperimentConfig('?exp=1&voice=on&quick=1', ua);
  const plain = log.readVoiceExperimentConfig('?exp=1&voice=on', ua);
  assert.equal(quick.quick, true);
  assert.equal(plain.quick, false);
  assert.ok(log.conditionLabel(quick).includes(';quick=1;'));
  assert.ok(log.conditionLabel(plain).endsWith(';ver=' + log.VOICE_COACH_FLOW_VERSION));
  assert.ok(!log.conditionLabel(plain).includes('quick'));

  const base = memoryStorage();
  base.setItem('voice-log-v1', '[{"event_id":"real"}]');
  const quickStorage = log.quickDemoStorage(base);
  assert.equal(quickStorage.getItem('voice-log-v1'), null, '빠른 시연은 실험 기록을 읽지 않는다');
  quickStorage.setItem('voice-log-v1', '[{"event_id":"demo"}]');
  assert.equal(base.getItem('voice-log-v1'), '[{"event_id":"real"}]', '실험 기록은 그대로');
  assert.equal(base.getItem(log.VOICE_LOG_QUICK_STORAGE_KEY), '[{"event_id":"demo"}]');
  quickStorage.removeItem('voice-log-v1');
  assert.equal(base.getItem('voice-log-v1'), '[{"event_id":"real"}]', '빠른 시연 초기화는 실험 기록을 지우지 않는다');
});

test('isQuickDemoSearch: quick=1 만 빠른 시연으로 본다', () => {
  assert.equal(log.isQuickDemoSearch('?exp=1&voice=on&quick=1'), true);
  assert.equal(log.isQuickDemoSearch('?exp=1&voice=on'), false);
  assert.equal(log.isQuickDemoSearch('?quick=0'), false);
});
