// 기본 운동 카탈로그 시드(20261209040000) + 원장 RPC anon 권한 회수(20261209050000) 검증.
// 합성 데이터만 쓴다(실제 회원·연락처 아님). 동작 이름은 기본 운동 목록의 공개 이름이다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import {
  applyMigration, createDb, migrations, role, seedMember, seedUsers,
} from './data-v2-fixture.mjs';

const trainerA = '00000000-0000-4000-8000-0000000000c1';
const members = [
  '00000000-0000-4000-8000-0000000001c1',
  '00000000-0000-4000-8000-0000000001c2',
  '00000000-0000-4000-8000-0000000001c3',
];
const SEED_FILE = '20261209040000_exercise_catalog_seed.sql';
const REVOKE_FILE = '20261209050000_revoke_anon_trainer_rpc.sql';
const rollback = (name) => readFileSync(new URL(`rollback/${name}`, migrations), 'utf8');
const trainerOnly = [
  'complete_lesson_with_plan(uuid,jsonb,jsonb,uuid)',
  'review_workouts(uuid[],text,uuid)',
  'ack_risk_alert(uuid,text)',
  'upsert_member_condition(uuid,text,text,text,text,date,uuid,uuid)',
  'resolve_member_condition(uuid,date,uuid)',
  'stop_plan_item(uuid,date,uuid)',
  'get_member_renewal_metrics(uuid,date,date)',
];
const memberToken = [
  'submit_workout(text,date,jsonb,text,text,uuid)',
  'save_lesson_precheck(text,text,integer,uuid)',
  'open_homework_loop(text)',
];

let db;
const plans = {};

async function homework(member, token, items) {
  const hw = (await db.query(`INSERT INTO public.homework(trainer_id, member_id, token, token_expires_at, why, status)
    VALUES($1,$2,$3, now() + interval '14 days', 'Synthetic legacy', 'sent') RETURNING id`,
  [trainerA, member, token.padEnd(24, 'x')])).rows[0].id;
  const ids = [];
  for (const [index, item] of items.entries()) {
    ids.push((await db.query(`INSERT INTO public.homework_items
      (homework_id, order_index, name, target_reps, effort_kind, reps, exercise_snapshot)
      VALUES($1,$2,$3,'10회','reps',10,$4::jsonb) RETURNING id`,
    [hw, index + 1, item.name, item.snapshot ? JSON.stringify(item.snapshot) : null])).rows[0].id);
  }
  return { hw, items: ids, token: token.padEnd(24, 'x') };
}

const exerciseOf = async (itemId) => (await db.query(
  `SELECT ec.name FROM public.homework_items hi LEFT JOIN public.exercise_catalog ec ON ec.id = hi.exercise_id
    WHERE hi.id = $1`, [itemId])).rows[0].name;

const snapshot = async () => (await db.query(`SELECT
  (SELECT count(*)::int FROM public.exercise_catalog) AS catalog,
  (SELECT count(*)::int FROM public.workouts) AS workouts,
  (SELECT count(*)::int FROM public.workout_items) AS items,
  (SELECT string_agg(hi.id::text || ':' || COALESCE(hi.exercise_id::text, '-'), ',' ORDER BY hi.id)
     FROM public.homework_items hi) AS mapping,
  (SELECT string_agg(wi.workout_id::text || wi.exercise_id::text || wi.completed::text || COALESCE(wi.pain_score::text, '-'),
     ',' ORDER BY wi.workout_id, wi.exercise_id) FROM public.workout_items wi) AS item_rows`)).rows[0];

const canExecute = async (roleName, signature) => (await db.query(
  'SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [roleName, `public.${signature}`])).rows[0].ok;

before(async () => {
  db = await createDb({ upTo: '20261201120000_member_link_check_and_live_events.sql' });
  await seedUsers(db, trainerA);
  for (const id of members) await seedMember(db, { id, trainer: trainerA });

  // 운영과 같은 모양: 시드 스냅샷 동작 + 매핑 안 되는 동작, 스냅샷 없는 옛 이름(표기 차이), v1 제출.
  plans.snap = await homework(members[0], 'seed-snap', [
    { name: '데드버그 (Deadbug)', snapshot: { source: 'seed', exercise_id: 'seed-17', content_version: 1, name: '데드버그 (Deadbug)' } },
    { name: 'QA 브릿지' },
  ]);
  plans.names = await homework(members[1], 'seed-names', [
    { name: '버드독 (Bird Dog)' },
    { name: '글루트 브릿지 (Glute Bridge)' },
    { name: '브릿지' },
  ]);
  plans.v1 = await homework(members[2], 'seed-v1', [{ name: '힙 힌지 드릴 (벽 터치)' }]);

  for (const [plan, level] of [[plans.snap, 6], [plans.names, 1]]) {
    const result = await role(db, 'anon', null, async () =>
      (await db.query('SELECT public.submit_homework_feedback_v2($1,$2::uuid[],$3,$4,$5::uuid) AS result',
        [plan.token, [plan.items[0]], level, null, crypto.randomUUID()])).rows[0].result);
    assert.equal(result.success, true, JSON.stringify(result));
  }
  const v1 = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.submit_homework_feedback($1,$2,$3,$4) AS result',
      [plans.v1.token, 'complete', 4, null])).rows[0].result);
  assert.equal(v1.success, true, JSON.stringify(v1));

  // Supabase 기본 권한 모델링: public 새 함수에 anon·authenticated EXECUTE 가 자동으로 붙는다.
  await db.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;');
  await applyMigration(db, '20261209000000_data_v2_expand.sql');
  await applyMigration(db, '20261209010000_data_v2_rpc.sql');
  await applyMigration(db, '20261209020000_data_v2_backfill.sql');
  await applyMigration(db, '20261209030000_data_v2_loop_ui.sql');
  db.beforeSeed = (await db.query('SELECT data_v2_backfill_check() AS r')).rows[0].r;
  await applyMigration(db, SEED_FILE);
});

after(async () => { await db?.close(); });

test('before the seed, an empty catalog leaves workout items unlinked (production state)', () => {
  assert.equal(db.beforeSeed.workout_items, 0);
  assert.equal(db.beforeSeed.home_workouts, 3);
  assert.equal(db.beforeSeed.ok, false);
});

test('seed inserts the 40 default exercises as reviewed, published version 1 rows', async () => {
  const rows = (await db.query(`SELECT count(*)::int AS n,
      count(*) FILTER (WHERE status = 'published' AND content_version = 1
        AND source_note = '기존 기본 운동 목록' AND reviewed_by = 'seed-import:lib/exercises/catalog.ts'
        AND reviewed_at IS NOT NULL)::int AS reviewed,
      count(DISTINCT name)::int AS names
    FROM public.exercise_catalog`)).rows[0];
  assert.deepEqual(rows, { n: 40, reviewed: 40, names: 40 });
  const hinge = (await db.query(`SELECT aliases, tags, equipment, default_effort_kind, default_rep_count
    FROM public.exercise_catalog WHERE name = '힙 힌지 드릴 (벽 터치)'`)).rows[0];
  assert.deepEqual(hinge, {
    aliases: ['벽 터치'], tags: ['고관절', '둔근'], equipment: ['벽'],
    default_effort_kind: 'reps', default_rep_count: 12,
  });
});

test('items map by seed snapshot, normalized name, or base name — never ambiguous partial names', async () => {
  assert.equal(await exerciseOf(plans.snap.items[0]), '데드버그 (Deadbug)');
  assert.equal(await exerciseOf(plans.snap.items[1]), null);
  assert.equal(await exerciseOf(plans.names.items[0]), '버드독 (Bird-Dog)');
  assert.equal(await exerciseOf(plans.names.items[1]), '글루트 브릿지');
  assert.equal(await exerciseOf(plans.names.items[2]), null);
  assert.equal(await exerciseOf(plans.v1.items[0]), '힙 힌지 드릴 (벽 터치)');
});

test('backfill rerun links workout items, carries pain, and the check is ok', async () => {
  const report = (await db.query('SELECT data_v2_backfill_check() AS r')).rows[0].r;
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.equal(report.home_workouts, 3);
  assert.equal(report.submissions_missing_workout, 0);
  assert.equal(report.item_results_missing_item, 0);
  assert.equal(report.discomfort_missing_pain, 0);
  const items = (await db.query(`SELECT ec.name, wi.completed, wi.pain_score
      FROM public.workout_items wi JOIN public.exercise_catalog ec ON ec.id = wi.exercise_id
     ORDER BY ec.name`)).rows;
  assert.deepEqual(items, [
    { name: '글루트 브릿지', completed: false, pain_score: 1 },
    { name: '데드버그 (Deadbug)', completed: true, pain_score: 6 },
    { name: '버드독 (Bird-Dog)', completed: true, pain_score: 1 },
    { name: '힙 힌지 드릴 (벽 터치)', completed: true, pain_score: 4 },
  ]);
});

test('seed migration is idempotent: a second run changes nothing', async () => {
  const first = await snapshot();
  await applyMigration(db, SEED_FILE);
  assert.deepEqual(await snapshot(), first);
  const dup = (await db.query(`SELECT
    (SELECT count(*)::int FROM (SELECT 1 FROM public.workout_items GROUP BY workout_id, exercise_id HAVING count(*) > 1) x) AS items,
    (SELECT count(*)::int FROM (SELECT 1 FROM public.homework_items WHERE exercise_id IS NOT NULL
       GROUP BY homework_id, exercise_id HAVING count(*) > 1) x) AS plan_items`)).rows[0];
  assert.deepEqual(dup, { items: 0, plan_items: 0 });
});

test('revoke removes anon EXECUTE from the 7 trainer RPCs only', async () => {
  for (const signature of trainerOnly) assert.equal(await canExecute('anon', signature), true, signature);
  await applyMigration(db, REVOKE_FILE);
  await applyMigration(db, REVOKE_FILE);
  for (const signature of trainerOnly) {
    assert.equal(await canExecute('anon', signature), false, signature);
    assert.equal(await canExecute('authenticated', signature), true, signature);
  }
  for (const signature of memberToken) assert.equal(await canExecute('anon', signature), true, signature);
  await assert.rejects(role(db, 'anon', null, () =>
    db.query('SELECT public.get_member_renewal_metrics($1::uuid)', [members[0]])), /permission denied/);
  const asTrainer = await role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT public.get_member_renewal_metrics($1::uuid) AS r', [members[0]])).rows[0].r);
  assert.equal(asTrainer.success, true, JSON.stringify(asTrainer));
});

test('rollbacks restore anon EXECUTE and remove seed rows with their workout items', async () => {
  await db.exec(rollback('20261209050000_revoke_anon_trainer_rpc.down.sql'));
  for (const signature of trainerOnly) assert.equal(await canExecute('anon', signature), true, signature);

  await db.exec(rollback('20261209040000_exercise_catalog_seed.down.sql'));
  const after = (await db.query(`SELECT
    (SELECT count(*)::int FROM public.exercise_catalog) AS catalog,
    (SELECT count(*)::int FROM public.workout_items) AS items,
    (SELECT count(*)::int FROM public.workouts) AS workouts,
    (SELECT count(*)::int FROM public.homework_items WHERE exercise_id IS NOT NULL) AS mapped`)).rows[0];
  assert.deepEqual(after, { catalog: 0, items: 0, workouts: 3, mapped: 0 });

  await applyMigration(db, SEED_FILE);
  await applyMigration(db, REVOKE_FILE);
  const report = (await db.query('SELECT data_v2_backfill_check() AS r')).rows[0].r;
  assert.equal(report.ok, true, JSON.stringify(report));
});
