import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const trainer = '00000000-0000-4000-8000-000000000001';
const otherTrainer = '00000000-0000-4000-8000-000000000002';
const memberA = '00000000-0000-4000-8000-0000000000a1';
const memberA2 = '00000000-0000-4000-8000-0000000000a2';
const memberB = '00000000-0000-4000-8000-0000000000b1';
const V1 = 'v1';
const V2 = 'v2';
let db;
const tokens = {};

const mkToken = () => `synthetic_${crypto.randomUUID().replaceAll('-', '')}`;
async function anon(work) {
  await db.exec('SET ROLE anon');
  try { return await work(); } finally { await db.exec('RESET ROLE'); }
}
const get = (token, version = V1) => anon(async () => (await db.query('SELECT public.get_member_consent($1,$2) AS r', [token, version])).rows[0].r);
const set = (token, agreed, version = V1) => anon(async () => (await db.query('SELECT public.set_member_consent($1,$2,$3) AS r', [token, version, agreed])).rows[0].r);
const rows = async (member) => (await db.query('SELECT policy_version, withdrawn_at IS NOT NULL AS withdrawn FROM public.member_consents WHERE member_id=$1 ORDER BY agreed_at, policy_version', [member])).rows;

async function homework(trainerId, memberId, token, extra = '') {
  await db.query(`INSERT INTO public.homework(trainer_id, member_id, token, token_expires_at, why, status ${extra ? ', revoked_at' : ''})
    VALUES($1,$2,$3, now() + interval '1 day', 'Practice', 'sent' ${extra ? ', now()' : ''})`, [trainerId, memberId, token]);
}

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE unprivileged;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
    $$ SELECT NULLIF(current_setting('test.actor',true),'')::uuid $$;`);
  const directory = new URL('../supabase/migrations/', import.meta.url);
  const files = readdirSync(directory).filter((f) => f.endsWith('.sql') && f <= '20260922100000_homework_public_item_requirements.sql').sort();
  for (const file of files) await db.exec(readFileSync(new URL(file, directory), 'utf8'));
  // 스케줄러 마이그레이션(btree_gist 필요)이 만드는 복합 유니크만 재현한다.
  await db.exec('ALTER TABLE public.members ADD CONSTRAINT members_id_trainer_key UNIQUE (id, trainer_id)');
  await db.exec(readFileSync(new URL('20261116000000_member_consents.sql', directory), 'utf8'));
  await db.query('INSERT INTO auth.users(id) VALUES($1),($2)', [trainer, otherTrainer]);
  await db.query(`INSERT INTO public.members(id,trainer_id,name,phone) VALUES($1,$2,'A',''),($3,$2,'A2',''),($4,$5,'B','')`,
    [memberA, trainer, memberA2, memberB, otherTrainer]);
  tokens.a = mkToken(); tokens.a2 = mkToken(); tokens.b = mkToken(); tokens.a_second = mkToken(); tokens.revoked = mkToken();
  await homework(trainer, memberA, tokens.a);
  await homework(trainer, memberA, tokens.a_second);
  await homework(trainer, memberA2, tokens.a2);
  await homework(otherTrainer, memberB, tokens.b);
  await homework(trainer, memberA2, tokens.revoked, 'revoked');
});
after(async () => { await db?.close(); });

test('처음에는 미동의, 동의하면 true, 같은 요청 반복은 한 행만 남는다', async () => {
  assert.deepEqual(await get(tokens.a), { success: true, agreed: false });
  assert.deepEqual(await set(tokens.a, true), { success: true, agreed: true });
  assert.deepEqual(await set(tokens.a, true), { success: true, agreed: true });
  assert.deepEqual(await get(tokens.a), { success: true, agreed: true });
  assert.equal((await rows(memberA)).length, 1);
});

test('동의는 회원 단위: 같은 회원의 새 숙제 링크에도 적용, 다른 회원에는 영향 없음', async () => {
  assert.deepEqual(await get(tokens.a_second), { success: true, agreed: true });
  assert.deepEqual(await get(tokens.a2), { success: true, agreed: false });
  assert.deepEqual(await get(tokens.b), { success: true, agreed: false });
});

test('동의서 버전이 바뀌면 다시 동의가 필요하다', async () => {
  assert.deepEqual(await get(tokens.a, V2), { success: true, agreed: false });
  assert.deepEqual(await set(tokens.a, true, V2), { success: true, agreed: true });
  assert.deepEqual(await get(tokens.a, V2), { success: true, agreed: true });
});

test('철회하면 모든 버전의 유효 동의가 철회되고 이력은 남는다', async () => {
  assert.deepEqual(await set(tokens.a, false), { success: true, agreed: false });
  assert.deepEqual(await get(tokens.a, V1), { success: true, agreed: false });
  assert.deepEqual(await get(tokens.a, V2), { success: true, agreed: false });
  const history = await rows(memberA);
  assert.equal(history.length, 2);
  assert.ok(history.every((row) => row.withdrawn));
  // 철회를 반복해도 안전하고, 다시 동의하면 새 행이 생긴다
  assert.deepEqual(await set(tokens.a, false), { success: true, agreed: false });
  assert.deepEqual(await set(tokens.a, true), { success: true, agreed: true });
  assert.equal((await rows(memberA)).length, 3);
});

test('없는 토큰·회수된 토큰·잘못된 입력은 기록을 만들지 않는다', async () => {
  const before = (await db.query('SELECT count(*)::int AS n FROM public.member_consents')).rows[0].n;
  assert.deepEqual(await get('nope'), { success: false, reason: 'not_found' });
  assert.deepEqual(await set('nope', true), { success: false, reason: 'not_found' });
  assert.deepEqual(await set(tokens.revoked, true), { success: false, reason: 'revoked' });
  assert.deepEqual(await set(tokens.a2, true, ''), { success: false, reason: 'invalid_policy_version' });
  assert.deepEqual(await set(tokens.a2, true, 'x'.repeat(65)), { success: false, reason: 'invalid_policy_version' });
  assert.deepEqual(await set(tokens.a2, null), { success: false, reason: 'invalid_agreed' });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.member_consents')).rows[0].n, before);
});

test('만료된 토큰은 조회·동의·철회 모두 거부되고 기록이 생기지 않는다', async () => {
  const token = mkToken();
  await db.query(`INSERT INTO public.homework(trainer_id, member_id, token, token_expires_at, why, status)
    VALUES($1,$2,$3, now() - interval '1 minute', 'Practice', 'sent')`, [trainer, memberA2, token]);
  const before = (await db.query('SELECT count(*)::int AS n FROM public.member_consents')).rows[0].n;
  assert.deepEqual(await get(token), { success: false, reason: 'expired' });
  assert.deepEqual(await set(token, true), { success: false, reason: 'expired' });
  assert.deepEqual(await set(token, false), { success: false, reason: 'expired' });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.member_consents')).rows[0].n, before);
});

test('익명·로그인 사용자는 테이블을 직접 읽거나 쓸 수 없고, 강사는 자기 회원 것만 읽는다', async () => {
  await anon(async () => {
    await assert.rejects(db.query('SELECT * FROM public.member_consents'));
    await assert.rejects(db.query(`INSERT INTO public.member_consents(member_id,trainer_id,consent_type,policy_version) VALUES($1,$2,'health_data','v1')`, [memberA, trainer]));
  });
  for (const [actor, expected] of [[trainer, true], [otherTrainer, false]]) {
    await db.query("SELECT set_config('test.actor',$1,false)", [actor]);
    await db.exec('SET ROLE authenticated');
    const visible = (await db.query('SELECT count(*)::int AS n FROM public.member_consents WHERE member_id=$1', [memberA])).rows[0].n > 0;
    await db.exec('RESET ROLE');
    assert.equal(visible, expected);
  }
  await db.exec('SET ROLE authenticated');
  await assert.rejects(db.query(`UPDATE public.member_consents SET withdrawn_at = now()`));
  await db.exec('RESET ROLE');
});

test('다른 강사의 회원으로는 동의 행을 만들 수 없다 (복합 FK)', async () => {
  await assert.rejects(db.query(`INSERT INTO public.member_consents(member_id,trainer_id,consent_type,policy_version) VALUES($1,$2,'health_data','v1')`, [memberA, otherTrainer]));
});
