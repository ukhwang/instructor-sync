import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { createDb, migrations, role, seedExercise, seedHomework, seedMember, seedUsers } from './data-v2-fixture.mjs';
import { loadModule } from './load-module.mjs';

const trainer = '00000000-0000-4000-8000-0000000000a1';
const stranger = '00000000-0000-4000-8000-0000000000a2';
const member = '00000000-0000-4000-8000-0000000000b1';
const { LEGAL_VERSION } = loadModule('lib/legal.ts');
const read = (name) => readFileSync(new URL(name, migrations), 'utf8');
let db, ex, plan, pass;
const anon = async (sql, params) => role(db, 'anon', null, async () => (await db.query(sql, params)).rows[0].r);
const status = () => anon('SELECT public.get_member_consent($1,$2) AS r', [plan.token, pass]);
const agree = (version = LEGAL_VERSION, privacy = true, health = true, p = pass) =>
  anon('SELECT public.record_member_consent($1,$2,$3,$4,$5) AS r', [plan.token, p, version, privacy, health]);
const writes = [
  () => anon(`SELECT public.submit_workout_checked($1,$2,(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date,$3::jsonb,'good',NULL,gen_random_uuid()) AS r`,
    [plan.token, pass, JSON.stringify([{ exercise_id: ex, completed: true }])]),
  () => anon('SELECT public.submit_homework_feedback_checked($1,$2,$3::uuid[],1,NULL,gen_random_uuid()) AS r', [plan.token, pass, plan.items]),
  () => anon(`SELECT public.report_homework_event_checked($1,$2,'pain',ARRAY['허리'],6,NULL,gen_random_uuid()) AS r`, [plan.token, pass]),
];

before(async () => {
  db = await createDb({ upTo: '20261225010000_member_consents.sql' });
  await seedUsers(db, trainer, stranger);
  await seedMember(db, { id: member, trainer, phone: '010-1234-5678' });
  ex = await seedExercise(db);
});
beforeEach(async () => {
  await db.exec('TRUNCATE public.homework CASCADE; TRUNCATE public.member_consents');
  plan = await seedHomework(db, { trainer, member, exercises: [ex] });
  pass = (await anon('SELECT public.verify_homework_member_phone($1,$2) AS r', [plan.token, '5678'])).pass;
});
after(async () => { await db?.close(); });

test('화면 문구 버전과 DB 동의 버전이 같다', async () => {
  assert.equal((await status()).version, LEGAL_VERSION);
});

test('동의 전에는 어떤 기록도 저장되지 않는다', async () => {
  assert.equal((await status()).agreed, false);
  for (const write of writes) assert.equal((await write()).reason, 'consent_required');
  assert.equal((await db.query('SELECT count(*)::int n FROM public.homework_logs')).rows[0].n, 0);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.workouts')).rows[0].n, 0);
});

test('둘 중 하나만 동의하거나 버전·확인증이 다르면 거절한다', async () => {
  assert.equal((await agree(LEGAL_VERSION, true, false)).reason, 'consent_incomplete');
  assert.equal((await agree(LEGAL_VERSION, false, true)).reason, 'consent_incomplete');
  assert.equal((await agree('2020-01-01')).reason, 'consent_version_mismatch');
  assert.equal((await agree(LEGAL_VERSION, true, true, null)).reason, 'phone_check_required');
  assert.equal((await status()).agreed, false);
});

test('동의하면 기록할 수 있고, 다시 눌러도 한 줄만 남는다', async () => {
  assert.equal((await agree()).success, true);
  assert.equal((await agree()).success, true);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.member_consents')).rows[0].n, 1);
  for (const write of writes) assert.equal((await write()).success, true);
});

test('동의 기록은 담당 원장만 읽고 아무도 직접 쓰지 못한다', async () => {
  await agree();
  const count = async (actor) => role(db, 'authenticated', actor, async () =>
    (await db.query('SELECT count(*)::int n FROM public.member_consents')).rows[0].n);
  assert.equal(await count(trainer), 1);
  assert.equal(await count(stranger), 0);
  await assert.rejects(role(db, 'authenticated', trainer, () => db.query('DELETE FROM public.member_consents')), /permission denied/);
  await assert.rejects(role(db, 'anon', null, () => db.query('SELECT * FROM public.member_consents')), /permission denied/);
});

test('롤백해도 동의 기록은 남고 기록 제출이 이어진다', async () => {
  await agree();
  await db.exec(read('rollback/20261225010000_member_consents.down.sql'));
  assert.equal((await db.query('SELECT count(*)::int n FROM public.member_consents')).rows[0].n, 1);
  assert.equal((await writes[1]()).success, true);
  await db.exec(read('20261225010000_member_consents.sql'));
  assert.equal((await status()).agreed, true);
});
