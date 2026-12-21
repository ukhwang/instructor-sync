import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const pick = loadModule('lib/demo-pick.ts');
const catalog = loadModule('lib/exercises/demo-pick-catalog.ts');
const seed = loadModule('lib/demo-seed.ts');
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

test('고른 운동: 주소 값으로 바꿨다가 그대로 되돌린다', () => {
  const items = [
    { name: '버드독 (Bird Dog)', sets: 3, reps: '10회' },
    { name: '플랭크', sets: 2, reps: '30초' },
  ];
  const encoded = pick.encodeDemoPick(items);
  assert.equal(encoded, '버드독 (Bird Dog)~3~10회,플랭크~2~30초');
  assert.deepEqual(pick.parseDemoPick(encoded), items);
  // URLSearchParams 를 거쳐도 같다
  const search = new URLSearchParams({ pick: encoded }).toString();
  assert.deepEqual(pick.readDemoPickFromSearch(`?${search}`), items);
});

test('고른 운동: 횟수 표기 정리와 잘못된 값 거르기', () => {
  assert.equal(pick.normalizePickReps('10회'), '10회');
  assert.equal(pick.normalizePickReps('12'), '12회');
  assert.equal(pick.normalizePickReps('10회 (각)'), '10회');
  assert.equal(pick.normalizePickReps('좌우 8회'), '8회');
  assert.equal(pick.normalizePickReps('10-12회'), '10회');
  assert.equal(pick.normalizePickReps('30초'), '30초');
  assert.equal(pick.normalizePickReps('30s'), '30초');
  assert.equal(pick.normalizePickReps('0회'), null);
  assert.equal(pick.normalizePickReps('엄청 많이'), null);
  assert.deepEqual(pick.parseDemoPick('버드독~0~10회,~3~10회,데드버그~3~10회'), [{ name: '데드버그', sets: 3, reps: '10회' }]);
  // 최대 3개
  assert.equal(pick.parseDemoPick('a~1~1회,b~1~1회,c~1~1회,d~1~1회').length, 3);
  assert.deepEqual(pick.parseDemoPick(null), []);
});

test('음성 코치 주소: 고른 운동이 없으면 기본 실험 링크와 같다', () => {
  assert.equal(pick.demoVoicePath([], { voice: 'on' }), '/h/demo-token?exp=1&voice=on');
  assert.equal(pick.demoVoicePath([], { voice: 'off' }), '/h/demo-token?exp=1&voice=off');
  assert.equal(pick.demoVoicePath([], { voice: 'on', quick: true }), '/h/demo-token?exp=1&voice=on&quick=1');
  const href = pick.demoVoicePath([{ name: '플랭크', sets: 2, reps: '30초' }], { voice: 'off', quick: true });
  const url = new URL(href, 'https://example.test');
  assert.equal(url.pathname, seed.DEMO_MEMBER_HOMEWORK_PATH);
  assert.equal(url.searchParams.get('exp'), '1');
  assert.equal(url.searchParams.get('voice'), 'off');
  assert.equal(url.searchParams.get('quick'), '1');
  assert.equal(url.searchParams.get('pick'), '플랭크~2~30초');
  assert.equal(pick.withoutDemoPick(url.search), '?exp=1&voice=off&quick=1');
});

test('고른 운동 숙제 id 는 기본 데모 숙제(demo-hw-1)와 다르고, 같은 운동이면 같다', () => {
  const a = pick.demoPickHomeworkId([{ name: '플랭크', sets: 2, reps: '30초' }]);
  const b = pick.demoPickHomeworkId([{ name: '플랭크', sets: 2, reps: '30초' }]);
  const c = pick.demoPickHomeworkId([{ name: '플랭크', sets: 3, reps: '30초' }]);
  assert.match(a, /^demo-hw-pick-/);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, 'demo-hw-1');
});

test('카탈로그: 데모 시드 지난 숙제 동작은 모두 찾는다', () => {
  for (const member of seed.DEMO_MEMBER_SEEDS) {
    for (const item of member.lastHomework.items) {
      const [resolved] = catalog.resolveDemoPicks([{ name: item.name, sets: item.sets, reps: '10회' }]);
      assert.ok(resolved, `${item.name} 을(를) 카탈로그에서 찾아야 한다`);
      assert.equal(resolved.sets, item.sets);
    }
  }
});

test('카탈로그: 세트·횟수는 고른 값 그대로, 템포는 3티어, 없는 이름은 버린다', () => {
  const resolved = catalog.resolveDemoPicks([
    { name: '버드독 (Bird Dog)', sets: 2, reps: '8회' },
    { name: '존재하지 않는 운동', sets: 3, reps: '10회' },
    { name: '마운틴 클라이머', sets: 3, reps: '20회' },
  ]);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].name, '버드독 (Bird Dog)');
  assert.equal(resolved[0].sets, 2);
  assert.equal(resolved[0].reps, '8회');
  assert.equal(resolved[0].secondsPerRep, 5);
  assert.ok(resolved[0].restSec >= 10 && resolved[0].restSec <= 120);
  assert.equal(resolved[1].secondsPerRep, 1.5);
});

test('카탈로그: master-db 검색 결과 이름은 다시 찾을 수 있다(헬스 DB 포함)', () => {
  const db = loadModule('lib/exercises/master-db.ts');
  const found = [...db.searchExercises('런지', { limit: 3 }), ...db.searchExercises('랫풀다운', { limit: 3 })];
  assert.ok(found.length > 0);
  for (const item of found) {
    const name = item.rehab?.name ?? item.nameKo;
    assert.ok(catalog.findCatalogExerciseByName(name), `${name}`);
  }
});

test('음성 로그: 고른 운동 기록은 조건에 pick 이 남고 저장소가 따로다', () => {
  const plain = log.readVoiceExperimentConfig('?exp=1&voice=on', '');
  assert.equal(plain.pick, null);
  assert.ok(!log.conditionLabel(plain).includes('pick='));

  const search = `?${new URLSearchParams({ exp: '1', voice: 'on', pick: '버드독 (Bird Dog)~3~10회,플랭크~2~30초' })}`;
  const config = log.readVoiceExperimentConfig(search, '');
  assert.equal(config.pick, '버드독3x10회+플랭크2x30초');
  assert.ok(log.conditionLabel(config).includes(';pick=버드독3x10회+플랭크2x30초;ver='));

  const base = memoryStorage();
  base.setItem('voice-log-v1', '[{"event_id":"real"}]');
  const pickStorage = log.pickDemoStorage(base);
  assert.equal(pickStorage.getItem('voice-log-v1'), null);
  pickStorage.setItem('voice-log-v1', '[{"event_id":"picked"}]');
  assert.equal(base.getItem('voice-log-v1'), '[{"event_id":"real"}]', '실험 기록은 그대로');
  assert.equal(base.getItem(log.VOICE_LOG_PICK_STORAGE_KEY), '[{"event_id":"picked"}]');
  log.pickDemoStorage(base, true).setItem('voice-log-v1', '[]');
  assert.equal(base.getItem(log.VOICE_LOG_PICK_QUICK_STORAGE_KEY), '[]');
});
