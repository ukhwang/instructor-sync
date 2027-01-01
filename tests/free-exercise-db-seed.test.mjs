// free-exercise-db 시드: 생성기 결정성, 병합·명명 규칙, 템포 티어, 마이그레이션 적용/롤백.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createDb, migrations, role, seedUsers } from './data-v2-fixture.mjs';
import { loadModule } from './load-module.mjs';
import { TEMPO_TIERS, loadInputs, renderAll } from '../scripts/free-exercise-db/build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { FREE_EXERCISE_DB_DRAFTS, FREE_EXERCISE_DB_META } = loadModule('lib/exercises/free-exercise-db.ts');
const { SEED_EXERCISES } = loadModule('lib/seed-exercises.ts');
const { REHAB_EXERCISES } = loadModule('lib/exercises/rehab-db.ts', {
  './master-db.instructions.json': JSON.parse(readFileSync(new URL('../lib/exercises/master-db.instructions.json', import.meta.url), 'utf8')),
});
const review = JSON.parse(readFileSync(new URL('../data/free-exercise-db/review.json', import.meta.url), 'utf8'));
const subset = JSON.parse(readFileSync(new URL('../data/free-exercise-db/source-subset.json', import.meta.url), 'utf8'));
const rollback = (name) => readFileSync(new URL(`rollback/${name}`, migrations), 'utf8');

test('커밋된 산출물이 생성기 출력과 같다(재실행 결과 동일)', () => {
  const out = execFileSync(process.execPath, ['scripts/free-exercise-db/build.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /최신 상태/);
  const a = renderAll(loadInputs());
  const b = renderAll(loadInputs());
  assert.deepEqual(a.files, b.files);
});

test('원본 부분집합에는 이미지 경로가 없고 출처는 Unlicense 원본이다', () => {
  assert.equal(subset.upstream.license, 'The Unlicense');
  assert.match(subset.upstream.sha256, /^[0-9a-f]{64}$/);
  for (const r of subset.records) assert.equal('images' in r, false, r.id);
  assert.equal(subset.records.length, FREE_EXERCISE_DB_DRAFTS.length);
});

test('모든 초안은 draft·media 없음·출처 표기 형식을 지킨다', () => {
  const ids = new Set(subset.records.map((r) => r.id));
  for (const [i, r] of FREE_EXERCISE_DB_DRAFTS.entries()) {
    assert.equal(r.status, 'draft');
    assert.equal(r.media_url, null);
    assert.equal(r.media_alt, null);
    const m = r.source_note.match(/^free-exercise-db:(.+) \(Unlicense\)$/);
    assert.ok(m && ids.has(m[1]), r.source_note);
    assert.equal(FREE_EXERCISE_DB_META[i].source_id, m[1]);
    assert.ok(r.name.length >= 1 && r.name.length <= 120);
    assert.ok(r.aliases.includes(subset.records.find((s) => s.id === m[1]).name), `${r.name}: 영문 원본명이 별칭에 없음`);
    assert.match(r.default_cue, /다\.$/);
  }
});

test('이름은 버전별로 겹치지 않고, 기본 운동과 같은 이름은 병합된 v2 초안뿐이다', () => {
  const keys = FREE_EXERCISE_DB_DRAFTS.map((r) => `${r.name}#${r.content_version}`);
  assert.equal(new Set(keys).size, keys.length);
  const seedByName = new Map(SEED_EXERCISES.map((s, i) => [s.name, { ...s, id: `seed-${i + 1}` }]));
  for (const [i, r] of FREE_EXERCISE_DB_DRAFTS.entries()) {
    const merged = FREE_EXERCISE_DB_META[i].merged_with;
    const seed = seedByName.get(r.name);
    if (merged.seed) {
      assert.equal(seed?.id, merged.seed, r.name);
      assert.equal(r.default_cue, seed.default_cue);
      assert.equal(r.default_reps, seed.default_reps);
      assert.equal(r.content_version, 2);
    } else {
      assert.equal(seed, undefined, `${r.name} 이 기본 운동 이름과 겹침`);
      assert.equal(r.content_version, 1);
    }
    if (merged.rehab) assert.ok(REHAB_EXERCISES.some((x) => x.id === merged.rehab), merged.rehab);
  }
  assert.equal(FREE_EXERCISE_DB_META.filter((m) => m.merged_with.seed).length, 7);
});

test('템포는 3티어 값만 쓰고, 운동량 칸이 수행 방식과 맞는다', () => {
  const allowed = new Set(Object.values(TEMPO_TIERS).map((t) => t.seconds_per_rep));
  for (const [i, r] of FREE_EXERCISE_DB_DRAFTS.entries()) {
    const tier = FREE_EXERCISE_DB_META[i].tempo_tier;
    assert.ok(allowed.has(r.default_seconds_per_rep));
    assert.equal(r.default_seconds_per_rep, TEMPO_TIERS[tier].seconds_per_rep);
    assert.ok(r.tags.includes(TEMPO_TIERS[tier].tag));
    if (r.default_effort_kind === 'hold') {
      assert.equal(r.default_rep_count, null);
      assert.ok(r.default_hold_seconds > 0 && r.default_hold_seconds <= 300);
      assert.equal(tier, 'slow');
    } else {
      assert.equal(r.default_hold_seconds, null);
      assert.ok(r.default_rep_count > 0 && r.default_rep_count <= 50);
    }
  }
  const tierOf = (sourceId) => FREE_EXERCISE_DB_META.find((m) => m.source_id === sourceId).tempo_tier;
  assert.equal(tierOf('Dead_Bug'), 'slow');
  assert.equal(tierOf('Butt_Lift_Bridge'), 'slow');
  assert.equal(tierOf('Bodyweight_Squat'), 'normal');
  assert.equal(tierOf('Pushups'), 'normal');
  assert.equal(tierOf('Mountain_Climbers'), 'fast');
  assert.equal(tierOf('Jumping_Jacks'), 'fast');
});

test('검수용 요약 합계가 행과 일치한다', () => {
  assert.equal(review.totals.selected, review.rows.length);
  assert.equal(Object.values(review.totals.by_tempo_tier).reduce((a, b) => a + b, 0), review.rows.length);
  assert.equal(Object.values(review.totals.by_equipment).reduce((a, b) => a + b, 0), review.rows.length);
  const csv = readFileSync(new URL('../data/free-exercise-db/review.csv', import.meta.url), 'utf8');
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.trim().split('\r\n').length, review.rows.length + 1);
});

let db;
before(async () => { db = await createDb(); });
after(async () => { await db?.close(); });

test('마이그레이션 적용 후 초안과 부위 연결이 들어가고, 앱 사용자에게는 보이지 않는다', async () => {
  const rows = (await db.query(`SELECT name, content_version, status, default_seconds_per_rep::float AS spr, media_url
    FROM public.exercise_catalog WHERE source_note LIKE 'free-exercise-db:%'`)).rows;
  assert.equal(rows.length, FREE_EXERCISE_DB_DRAFTS.length);
  assert.ok(rows.every((r) => r.status === 'draft' && r.media_url === null));
  const byName = new Map(rows.map((r) => [`${r.name}#${r.content_version}`, r.spr]));
  for (const r of FREE_EXERCISE_DB_DRAFTS) assert.equal(byName.get(`${r.name}#${r.content_version}`), r.default_seconds_per_rep);
  const links = (await db.query(`SELECT count(*)::int AS n FROM public.exercise_body_parts bp
    JOIN public.exercise_catalog ec ON ec.id = bp.exercise_id WHERE ec.source_note LIKE 'free-exercise-db:%'`)).rows[0].n;
  assert.equal(links, FREE_EXERCISE_DB_META.reduce((a, m) => a + m.body_parts.length, 0));
  const trainer = '00000000-0000-4000-8000-0000000fedb1';
  await seedUsers(db, trainer);
  const visible = await role(db, 'authenticated', trainer, async () =>
    (await db.query(`SELECT count(*)::int AS n FROM public.exercise_catalog WHERE source_note LIKE 'free-exercise-db:%'`)).rows[0].n);
  assert.equal(visible, 0);
});

test('같은 시드를 다시 실행해도 행이 늘지 않는다', async () => {
  const count = async () => (await db.query(`SELECT count(*)::int AS n FROM public.exercise_catalog`)).rows[0].n;
  const before = await count();
  await db.exec(readFileSync(new URL('20261221010000_free_exercise_db_seed.sql', migrations), 'utf8'));
  assert.equal(await count(), before);
});

test('템포 칸은 3티어 범위 밖 값을 거부한다', async () => {
  await assert.rejects(db.query(`INSERT INTO public.exercise_catalog(name, default_seconds_per_rep) VALUES('Synthetic tempo', 0)`), /check/i);
  await assert.rejects(db.query(`INSERT INTO public.exercise_catalog(name, default_seconds_per_rep) VALUES('Synthetic tempo', 11)`), /check/i);
});

test('롤백은 이 시드의 초안만 지우고 게시된 행은 남긴다', async () => {
  const kept = 'free-exercise-db:Plank (Unlicense)';
  await db.query(`INSERT INTO public.exercise_catalog(name, source_note, reviewed_by, reviewed_at, status, content_version)
    VALUES('Synthetic published plank', $1, 'QA reviewer', now(), 'published', 1)`, [kept]);
  await db.exec(rollback('20261221010000_free_exercise_db_seed.down.sql'));
  const left = (await db.query(`SELECT name FROM public.exercise_catalog WHERE source_note LIKE 'free-exercise-db:%'`)).rows;
  assert.deepEqual(left.map((r) => r.name), ['Synthetic published plank']);
  await db.exec(rollback('20261221000000_exercise_catalog_tempo.down.sql'));
  const col = (await db.query(`SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'exercise_catalog' AND column_name = 'default_seconds_per_rep'`)).rows;
  assert.equal(col.length, 0);
});
