import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { before, beforeEach, after, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

// 합성 데이터만 쓴다. 실제 회원 연락처가 아니다.
let db;
const trainer = '00000000-0000-4000-8000-0000000000a1';
const outsider = '00000000-0000-4000-8000-0000000000a2';
const member = '00000000-0000-4000-8000-0000000000b1';
const noPhoneMember = '00000000-0000-4000-8000-0000000000b2';
const otherMember = '00000000-0000-4000-8000-0000000000b3';
const migration = '20261201120000_member_link_check_and_live_events.sql';
const directory = new URL('../supabase/migrations/', import.meta.url);
let openBefore;

async function anon(work) {
  await db.exec('SET ROLE anon');
  try { return await work(); } finally { await db.exec('RESET ROLE'); }
}
const call = async (sql, params) => (await anon(() => db.query(sql, params))).rows[0].result;
const verify = (token, last4) => call('SELECT public.verify_homework_member_phone($1,$2) AS result', [token, last4]);
const open = (token, pass = null) => call('SELECT public.open_homework_checked($1,$2) AS result', [token, pass]);
const report = ({ token = 'active', pass, kind = 'pain', areas = ['허리'], level = 6, note = null, request = crypto.randomUUID() }) =>
  call('SELECT public.report_homework_event($1,$2,$3,$4::text[],$5::integer,$6,$7::uuid) AS result',
    [token, pass, kind, areas, level, note, request]);

async function homework(token, memberId = member, owner = trainer, expires = "now()+interval '1 day'") {
  const id = (await db.query(`INSERT INTO public.homework(trainer_id,member_id,token,token_expires_at,why,status)
    VALUES($1,$2,$3,${expires},'Synthetic why','sent') RETURNING id`, [owner, memberId, token])).rows[0].id;
  await db.query(`INSERT INTO public.homework_items(homework_id,order_index,name,reps,requirement)
    VALUES($1,1,'Synthetic move',10,'required')`, [id]);
  return id;
}
async function definition(name) {
  return (await db.query(`SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE proname=$1`, [name])).rows.map(r => r.d);
}

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto, btree_gist } });
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE unprivileged;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
      $$ SELECT NULLIF(current_setting('test.actor',true),'')::uuid $$;`);
  for (const file of readdirSync(directory).filter(f => f.endsWith('.sql') && f < migration).sort()) {
    await db.exec(readFileSync(new URL(file, directory), 'utf8'));
  }
  openBefore = await definition('open_homework');
  await db.exec(readFileSync(new URL(migration, directory), 'utf8'));
  await db.query('INSERT INTO auth.users(id) VALUES($1),($2)', [trainer, outsider]);
  await db.query(`INSERT INTO public.members(id,trainer_id,name,phone) VALUES
    ($1,$4,'Synthetic A','010-1234-5678'),($2,$4,'Synthetic B',''),($3,$5,'Synthetic C','010-9999-0000')`,
    [member, noPhoneMember, otherMember, trainer, outsider]);
});

beforeEach(async () => {
  await db.exec('TRUNCATE public.homework CASCADE');
});
after(async () => { await db?.close(); });

test('additive: existing open_homework definition and anon grant are unchanged', async () => {
  assert.deepEqual(await definition('open_homework'), openBefore);
  await homework('active');
  const legacy = await call("SELECT public.open_homework('active') AS result");
  assert.equal(legacy.success, true);
});

test('phone check is required before any homework content is returned or status changes', async () => {
  const id = await homework('active');
  const gated = await open('active');
  assert.deepEqual(gated, { success: false, reason: 'phone_check_required', member: { name: 'Synthetic A' } });
  assert.equal((await db.query('SELECT status FROM public.homework WHERE id=$1', [id])).rows[0].status, 'sent');
  assert.equal((await open('active', 'f'.repeat(64))).reason, 'phone_check_required');
});

test('correct last four issues a hashed pass that opens only its own homework', async () => {
  const id = await homework('active');
  await homework('other', otherMember, outsider);
  const result = await verify('active', '5678');
  assert.equal(result.success, true);
  assert.match(result.pass, /^[0-9a-f]{64}$/);
  const stored = (await db.query('SELECT pass_hash FROM public.homework_member_passes')).rows;
  assert.equal(stored.length, 1);
  assert.notEqual(stored[0].pass_hash, result.pass, 'raw pass is never stored');

  const opened = await open('active', result.pass);
  assert.equal(opened.success, true);
  assert.equal(opened.items.length, 1);
  assert.equal(opened.member.name, 'Synthetic A');
  assert.equal(opened.progress.streak_days, 0);
  assert.equal(JSON.stringify(opened).includes('010-'), false, 'phone never leaves the database');
  assert.equal((await db.query('SELECT status FROM public.homework WHERE id=$1', [id])).rows[0].status, 'opened');

  const crossed = await open('other', result.pass);
  assert.equal(crossed.reason, 'phone_check_required', 'a pass cannot open another member homework');
});

test('five wrong attempts lock the link for fifteen minutes, even for the right digits', async () => {
  await homework('active');
  for (let i = 1; i <= 4; i++) {
    assert.deepEqual(await verify('active', '0000'), { success: false, reason: 'mismatch', remaining_attempts: 5 - i });
  }
  const locked = await verify('active', '0000');
  assert.equal(locked.reason, 'locked');
  assert.equal(locked.retry_after_seconds, 900);
  assert.equal((await verify('active', '5678')).reason, 'locked');
  await db.query("UPDATE public.homework_member_checks SET locked_until = now() - interval '1 second'");
  assert.equal((await verify('active', '5678')).success, true);
});

test('invalid input, missing, revoked and expired links return reasons without side effects', async () => {
  await homework('active');
  for (const bad of ['12a4', '123', '12345', null]) assert.equal((await verify('active', bad)).reason, 'invalid_input');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.homework_member_checks')).rows[0].n, 0);
  assert.equal((await verify('missing', '5678')).reason, 'not_found');
  assert.equal((await open('missing')).reason, 'not_found');
  await homework('gone');
  await db.query("UPDATE public.homework SET status='revoked', revoked_at=now() WHERE token='gone'");
  assert.equal((await verify('gone', '5678')).reason, 'revoked');
  assert.equal((await open('gone')).reason, 'revoked');
  await homework('old', member, trainer, "now()-interval '1 minute'");
  assert.equal((await verify('old', '5678')).reason, 'expired');
  assert.equal((await open('old')).reason, 'expired');
});

test('members without four phone digits open without a check', async () => {
  await homework('nophone', noPhoneMember);
  const opened = await open('nophone');
  assert.equal(opened.success, true);
  assert.equal(opened.member.name, 'Synthetic B');
});

test('live pain and question events need the pass and land in the homework log immediately', async () => {
  const id = await homework('active');
  assert.equal((await report({})).reason, 'phone_check_required');
  const { pass } = await verify('active', '5678');

  const pain = await report({ pass, areas: ['허리', ' 무릎 ', '허리'], level: 9, note: '데드버그 할 때 찌릿해요' });
  assert.equal(pain.success, true);
  const question = await report({ pass, kind: 'question', areas: null, level: null, note: '발 간격은 어느 정도예요?' });
  assert.equal(question.success, true);

  const logs = (await db.query('SELECT kind,payload FROM public.homework_logs WHERE homework_id=$1 ORDER BY created_at', [id])).rows;
  assert.deepEqual(logs.map(l => l.kind), ['pain', 'note']);
  assert.deepEqual(logs[0].payload.pain_areas, ['무릎', '허리']);
  assert.equal(logs[0].payload.pain_level, 9);
  assert.equal(logs[0].payload.source, 'live');
  assert.equal(logs[1].payload.question, true);
  assert.equal((await db.query('SELECT status FROM public.homework WHERE id=$1', [id])).rows[0].status, 'sent',
    'live events do not submit or close the homework');
  const ledger = JSON.stringify((await db.query('SELECT * FROM public.homework_member_event_requests')).rows);
  assert.equal(ledger.includes('active'), false, 'raw token is not stored');
});

test('event retries are idempotent and conflicting payloads are rejected', async () => {
  const id = await homework('active');
  const { pass } = await verify('active', '5678');
  const request = crypto.randomUUID();
  const first = await report({ pass, request });
  assert.deepEqual(await report({ pass, request }), first);
  assert.equal((await report({ pass, request, level: 3 })).reason, 'request_payload_conflict');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.homework_logs WHERE homework_id=$1", [id])).rows[0].n, 1);
});

test('event inputs are validated and capped per homework', async () => {
  await homework('active');
  const { pass } = await verify('active', '5678');
  assert.equal((await report({ pass, kind: 'delete' })).reason, 'invalid_kind');
  assert.equal((await report({ pass, areas: [] })).reason, 'invalid_pain_areas');
  assert.equal((await report({ pass, areas: ['아주아주아주아주긴부위이름'] })).reason, 'invalid_pain_areas');
  assert.equal((await report({ pass, level: 11 })).reason, 'invalid_pain_level');
  assert.equal((await report({ pass, kind: 'question', areas: null, level: null, note: '  ' })).reason, 'invalid_note');
  assert.equal((await report({ pass, note: 'x'.repeat(501) })).reason, 'invalid_note');
  assert.equal((await report({ pass, request: null })).reason, 'invalid_request_id');
  for (let i = 0; i < 30; i++) assert.equal((await report({ pass })).success, true);
  assert.equal((await report({ pass })).reason, 'too_many_events');
});

test('progress counts consecutive KST days of this member submissions only', async () => {
  const days = [0, 1, 2, 4];
  for (const day of days) {
    const id = await homework(`past-${day}`);
    await db.query(`INSERT INTO public.homework_submissions(homework_id,snapshot,snapshot_hash,submitted_at)
      VALUES($1,'{}'::jsonb,$2,now() - ($3 || ' days')::interval)`, [id, 'a'.repeat(64), String(day)]);
  }
  const otherId = await homework('other', otherMember, outsider);
  await db.query(`INSERT INTO public.homework_submissions(homework_id,snapshot,snapshot_hash,submitted_at)
    VALUES($1,'{}'::jsonb,$2,now() - interval '3 days')`, [otherId, 'b'.repeat(64)]);
  await homework('active');
  const { pass } = await verify('active', '5678');
  const opened = await open('active', pass);
  assert.equal(opened.progress.streak_days, 3);
  assert.ok(opened.progress.week_count >= 1);
});

test('anon can run only the three public functions and cannot touch the new tables', async () => {
  const { rows: [privileges] } = await db.query(`SELECT
    has_function_privilege('anon','public.verify_homework_member_phone(text,text)','EXECUTE') AS verify,
    has_function_privilege('anon','public.open_homework_checked(text,text)','EXECUTE') AS open,
    has_function_privilege('anon','public.report_homework_event(text,text,text,text[],integer,text,uuid)','EXECUTE') AS report,
    has_function_privilege('anon','public.homework_member_pass_valid(uuid,text)','EXECUTE') AS pass_helper,
    has_function_privilege('anon','public.homework_member_phone_last4(text)','EXECUTE') AS phone_helper,
    has_function_privilege('unprivileged','public.verify_homework_member_phone(text,text)','EXECUTE') AS public_verify`);
  assert.deepEqual(privileges, { verify: true, open: true, report: true, pass_helper: false, phone_helper: false, public_verify: false });
  for (const table of ['homework_member_checks', 'homework_member_passes', 'homework_member_event_requests']) {
    for (const action of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      const { rows: [row] } = await db.query(`SELECT has_table_privilege('anon','public.${table}',$1) AS ok`, [action]);
      assert.equal(row.ok, false, `${table} ${action}`);
    }
  }
});
