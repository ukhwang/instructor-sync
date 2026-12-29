import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { createDb, migrations, role, seedExercise, seedHomework, seedMember, seedUsers } from './data-v2-fixture.mjs';

// 합성 데이터만 쓴다.
const trainer = '00000000-0000-4000-8000-0000000000a1';
const member = '00000000-0000-4000-8000-0000000000b1';
const other = '00000000-0000-4000-8000-0000000000b2';
const up = readFileSync(new URL('20261225000000_member_link_guard.sql', migrations), 'utf8');
const down = readFileSync(new URL('rollback/20261225000000_member_link_guard.down.sql', migrations), 'utf8');
let db, ex, plan;

const anon = async (sql, params = []) => role(db, 'anon', null, async () => (await db.query(sql, params)).rows[0].r);
const passFor = async (token, last4) =>
  (await anon('SELECT public.verify_homework_member_phone($1,$2) AS r', [token, last4])).pass;
const today = `(clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date`;
const workout = (token, pass) => anon(
  `SELECT public.submit_workout_checked($1,$2,${today},$3::jsonb,'good',NULL,gen_random_uuid()) AS r`,
  [token, pass, JSON.stringify([{ exercise_id: ex, completed: true }])]);
const feedback = (token, pass) => anon(
  'SELECT public.submit_homework_feedback_checked($1,$2,$3::uuid[],1,NULL,gen_random_uuid()) AS r', [token, pass, plan.items]);

before(async () => {
  db = await createDb({ upTo: '20261225000000_member_link_guard.sql' });
  await seedUsers(db, trainer);
  await seedMember(db, { id: member, trainer, phone: '010-1234-5678' });
  await seedMember(db, { id: other, trainer, phone: '010-9999-0000' });
  ex = await seedExercise(db);
});
beforeEach(async () => {
  await db.exec('TRUNCATE public.homework CASCADE');
  plan = await seedHomework(db, { trainer, member, exercises: [ex] });
});
after(async () => { await db?.close(); });

test('토큰만으로는 옛 함수를 부를 수 없다 (anon·authenticated)', async () => {
  const calls = [
    ['SELECT public.open_homework($1) AS r', [plan.token]],
    ['SELECT public.open_homework_loop($1) AS r', [plan.token]],
    [`SELECT public.save_lesson_precheck($1,'good',NULL,gen_random_uuid()) AS r`, [plan.token]],
    [`SELECT public.submit_workout($1,${today},'[]'::jsonb,NULL,NULL,gen_random_uuid()) AS r`, [plan.token]],
    [`SELECT public.submit_homework_feedback($1,'complete',1,NULL) AS r`, [plan.token]],
    [`SELECT public.submit_homework_feedback_v2($1,'{}'::uuid[],1,NULL,gen_random_uuid()) AS r`, [plan.token]],
    ['SELECT public.member_link_reject_reason($1,NULL) AS r', [plan.token]],
  ];
  for (const who of ['anon', 'authenticated']) {
    for (const [sql, params] of calls) {
      await assert.rejects(role(db, who, trainer, () => db.query(sql, params)), /permission denied/, `${who}: ${sql}`);
    }
  }
});

test('확인증이 없거나 틀리면 조회·제출이 막히고 아무것도 저장되지 않는다', async () => {
  for (const pass of [null, 'f'.repeat(64), 'bad']) {
    assert.deepEqual(await anon('SELECT public.open_homework_loop_checked($1,$2) AS r', [plan.token, pass]),
      { success: false, reason: 'phone_check_required' });
    assert.equal((await workout(plan.token, pass)).reason, 'phone_check_required');
    assert.equal((await feedback(plan.token, pass)).reason, 'phone_check_required');
    assert.equal((await anon(`SELECT public.save_lesson_precheck_checked($1,$2,'good',NULL,gen_random_uuid()) AS r`,
      [plan.token, pass])).reason, 'phone_check_required');
  }
  for (const table of ['workouts', 'homework_submissions', 'homework_logs']) {
    assert.equal((await db.query(`SELECT count(*)::int n FROM public.${table}`)).rows[0].n, 0, table);
  }
});

test('확인을 통과하면 열기·동작 기록·최종 제출이 이어진다', async () => {
  const pass = await passFor(plan.token, '5678');
  assert.equal((await anon('SELECT public.open_homework_checked($1,$2) AS r', [plan.token, pass])).success, true);
  assert.equal((await anon('SELECT public.open_homework_loop_checked($1,$2) AS r', [plan.token, pass])).success, true);
  assert.equal((await workout(plan.token, pass)).success, true);
  assert.equal((await feedback(plan.token, pass)).success, true);
});

test('다른 회원의 확인증은 통하지 않는다', async () => {
  const foreign = await seedHomework(db, { trainer, member: other, exercises: [ex] });
  const pass = await passFor(foreign.token, '0000');
  assert.equal((await workout(plan.token, pass)).reason, 'phone_check_required');
});

test('회수·만료·없는 토큰은 확인증과 상관없이 거절된다', async () => {
  const pass = await passFor(plan.token, '5678');
  await db.query('UPDATE public.homework SET revoked_at = now() WHERE id = $1', [plan.hw]);
  assert.equal((await workout(plan.token, pass)).reason, 'revoked');
  await db.query(`UPDATE public.homework SET revoked_at = NULL, token_expires_at = now() - interval '1 minute' WHERE id = $1`, [plan.hw]);
  assert.equal((await workout(plan.token, pass)).reason, 'expired');
  assert.equal((await workout('nope', pass)).reason, 'not_found');
});

test('롤백하면 옛 입구가 돌아오고, 다시 적용하면 닫힌다', async () => {
  await db.exec(down);
  assert.equal((await anon('SELECT public.open_homework($1) AS r', [plan.token])).success, true);
  await db.exec(up);
  await assert.rejects(anon('SELECT public.open_homework($1) AS r', [plan.token]), /permission denied/);
});
