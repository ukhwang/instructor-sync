import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import {
  applyMigration, createDb, migrations, role, seedMember, seedUsers,
} from './data-v2-fixture.mjs';

const trainerA = '00000000-0000-4000-8000-00000000000a';
const memberA = '00000000-0000-4000-8000-00000000010a';
const memberB = '00000000-0000-4000-8000-00000000010b';
const rollback = (name) => readFileSync(new URL(`rollback/${name}`, migrations), 'utf8');

let db;
let ex1;
const legacyFunctions = new Set([
  'open_homework', 'open_homework_checked', 'submit_homework_feedback', 'submit_homework_feedback_v2',
  'create_homework', 'create_homework_v2', 'report_homework_event', 'complete_lesson', 'log_homework',
]);
const definitions = async () => (await db.query(
  `SELECT oid::regprocedure::text AS signature, pg_get_functiondef(oid) AS definition
     FROM pg_proc WHERE proname = ANY($1::text[]) ORDER BY oid`, [[...legacyFunctions]])).rows;

async function legacyExercise(name = 'Synthetic mapped') {
  return (await db.query(`INSERT INTO public.exercise_catalog
    (name, status, source_note, reviewed_by, reviewed_at)
    VALUES($1, 'published', 'synthetic source', 'synthetic reviewer', now()) RETURNING id`, [name])).rows[0].id;
}

async function legacyHomework({ member, token, snapshots }) {
  const hw = (await db.query(`INSERT INTO public.homework(trainer_id, member_id, token, token_expires_at, why, status)
    VALUES($1,$2,$3, now() + interval '14 days', 'Synthetic legacy', 'sent') RETURNING id`,
  [trainerA, member, token])).rows[0].id;
  const items = [];
  for (const [index, snapshot] of snapshots.entries()) {
    items.push((await db.query(`INSERT INTO public.homework_items
      (homework_id, order_index, name, target_reps, effort_kind, reps, exercise_snapshot)
      VALUES($1,$2,$3,'10회','reps',10,$4::jsonb) RETURNING id`,
    [hw, index + 1, `Legacy ${index + 1}`, snapshot ? JSON.stringify(snapshot) : null])).rows[0].id);
  }
  return { hw, items, token };
}

before(async () => {
  // 데이터 v2 이전 스키마에서 실제 v2 제출 경로로 원본 데이터를 만든다.
  db = await createDb({ upTo: '20261201120000_member_link_check_and_live_events.sql' });
  await seedUsers(db, trainerA);
  await seedMember(db, { id: memberA, trainer: trainerA });
  await seedMember(db, { id: memberB, trainer: trainerA });
  ex1 = await legacyExercise();
  const first = await legacyHomework({
    member: memberA, token: 'legacy-token-a'.padEnd(24, 'x'),
    snapshots: [{ source: 'database', exercise_id: ex1, content_version: 1 }, null],
  });
  const second = await legacyHomework({
    member: memberB, token: 'legacy-token-b'.padEnd(24, 'y'),
    snapshots: [{ id: ex1 }],
  });
  for (const [plan, level] of [[first, 6], [second, 3]]) {
    const result = await role(db, 'anon', null, async () =>
      (await db.query('SELECT public.submit_homework_feedback_v2($1,$2::uuid[],$3,$4,$5::uuid) AS result',
        [plan.token, plan.items, level, null, crypto.randomUUID()])).rows[0].result);
    assert.equal(result.success, true, JSON.stringify(result));
  }
  db.legacyDefinitions = await definitions();
  // 실제 Supabase 기본 권한을 로컬에서 모델링(RLS 시험용).
  await db.exec(`GRANT SELECT ON public.homework, public.homework_items, public.homework_logs,
    public.homework_submissions, public.homework_item_results, public.exercise_catalog TO authenticated;`);
  await applyMigration(db, '20261209000000_data_v2_expand.sql');
  await applyMigration(db, '20261209010000_data_v2_rpc.sql');
  await applyMigration(db, '20261209020000_data_v2_backfill.sql');
});

after(async () => { await db?.close(); });

test('data v2 migrations never change legacy RPC definitions or signatures', async () => {
  assert.deepEqual(await definitions(), db.legacyDefinitions);
});

test('backfill maps snapshots, submissions and item results exactly once', async () => {
  const first = (await db.query('SELECT data_v2_backfill_check() AS report')).rows[0].report;
  assert.equal(first.submissions, 2);
  assert.equal(first.home_workouts, 2);
  assert.equal(first.item_results, 3);
  assert.equal(first.workout_items, 2);
  assert.equal(first.item_results_unmapped, 1);
  assert.equal(first.submissions_missing_workout, 0);
  assert.equal(first.item_results_missing_item, 0);
  assert.equal(first.discomfort_missing_pain, 0);
  assert.equal(first.ok, true);

  // 스냅샷 키가 'exercise_id' 든 'id' 든 카탈로그 행으로 이어진다.
  const mapped = (await db.query(`SELECT exercise_id FROM public.homework_items
    WHERE exercise_snapshot->>'exercise_id' = $1 OR exercise_snapshot->>'id' = $1 ORDER BY order_index`, [ex1])).rows;
  assert.deepEqual(mapped.map((row) => row.exercise_id), [ex1, ex1]);
  assert.equal((await db.query("SELECT exercise_id FROM public.homework_items WHERE exercise_snapshot IS NULL")).rows[0].exercise_id, null);

  // 수행일·통증·완료가 원본과 같다.
  const workouts = (await db.query('SELECT performed_on, kind FROM public.workouts ORDER BY performed_on')).rows;
  assert.equal(workouts.length, 2);
  assert.ok(workouts.every((row) => row.kind === 'home'));
  const items = (await db.query('SELECT completed, pain_score, pain_body_part_id FROM public.workout_items ORDER BY pain_score')).rows;
  assert.deepEqual(items, [
    { completed: true, pain_score: 3, pain_body_part_id: null },
    { completed: true, pain_score: 6, pain_body_part_id: null },
  ]);

  // 멱등: 다시 돌려도 늘지 않는다.
  await applyMigration(db, '20261209020000_data_v2_backfill.sql');
  const second = (await db.query('SELECT data_v2_backfill_check() AS report')).rows[0].report;
  assert.deepEqual(second, first);
});

test('after both rollback scripts the new tables are gone and legacy paths still work', async () => {
  await db.exec(rollback('20261209010000_data_v2_rpc.down.sql'));
  await db.exec(rollback('20261209000000_data_v2_expand.down.sql'));

  const remaining = (await db.query(`SELECT count(*)::int AS n FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name IN ('centers','body_parts','exercise_body_parts',
      'member_conditions','workouts','workout_items','risk_alerts','workout_requests','lesson_completion_requests')`)).rows[0].n;
  assert.equal(remaining, 0);
  const columns = (await db.query(`SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name IN ('center_id','exercise_id','frequency_kind','plan_state','precheck_condition')`)).rows[0].n;
  assert.equal(columns, 0);

  // 기존 계약 그대로: 정의가 변하지 않았고, 실제 호출도 성공한다.
  assert.deepEqual(await definitions(), db.legacyDefinitions);
  const plan = await legacyHomework({
    member: memberA, token: 'legacy-token-c'.padEnd(24, 'z'), snapshots: [null],
  });
  const submit = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.submit_homework_feedback_v2($1,$2::uuid[],$3,$4,$5::uuid) AS result',
      ['legacy-token-c'.padEnd(24, 'z'), plan.items, 5, '복구 후', crypto.randomUUID()])).rows[0].result);
  assert.equal(submit.success, true);
  const opened = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.open_homework($1) AS result', ['legacy-token-a'.padEnd(24, 'x')])).rows[0].result);
  assert.equal(opened.success, true);
  assert.equal(opened.items.length, 2);
});
