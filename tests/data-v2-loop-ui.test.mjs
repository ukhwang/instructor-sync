import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import {
  createDb, role, seedExercise, seedHomework, seedLesson, seedMember, seedUsers,
} from './data-v2-fixture.mjs';

// 3단계 화면용 읽기 RPC(open_homework_loop): 토큰 범위 읽기·24시간 사전 체크·원장 한마디.
let db;
const trainerA = '00000000-0000-4000-8000-00000000002a';
const trainerB = '00000000-0000-4000-8000-00000000002b';
const memberA = '00000000-0000-4000-8000-00000000020a';
let ex1, ex2, plan;

const anon = (work) => role(db, 'anon', null, work);

async function openLoop(token) {
  return (await anon(() => db.query('SELECT public.open_homework_loop($1) AS result', [token]))).rows[0].result;
}

before(async () => {
  // 이 파일은 옛 RPC 본문의 규칙을 검사한다. 외부 권한 회수(20261225000000)는 member-link-guard-db 에서 본다.
  db = await createDb({ upTo: '20261224164603_profiles_security_guard.sql' });
  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA, name: '합성 회원' });
  ex1 = await seedExercise(db, { name: '합성 스쿼트', measureUnit: 'deg', betterDirection: 'up', isAssessment: true });
  ex2 = await seedExercise(db, { name: '합성 브릿지' });
});

beforeEach(async () => {
  await db.exec(`TRUNCATE public.risk_alerts, public.workout_items, public.workouts,
    public.workout_requests, public.lesson_completion_requests, public.homework_submissions,
    public.homework_item_results, public.homework_logs, public.homework_items, public.homework CASCADE;
    TRUNCATE public.lessons CASCADE;`);
  plan = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [ex1, ex2], createdDaysAgo: 3 });
});

after(async () => { await db?.close(); });

test('토큰으로 플랜 동작·측정 단위·평가 여부를 읽는다', async () => {
  const result = await openLoop(plan.token);
  assert.equal(result.success, true);
  assert.equal(result.plan.items.length, 2);
  assert.equal(result.plan.items[0].exerciseId, ex1);
  assert.equal(result.plan.items[0].measureUnit, 'deg');
  assert.equal(result.plan.items[0].isAssessment, true);
  assert.equal(result.plan.items[1].isAssessment, false);
  assert.equal(result.plan.planState, 'active');
});

test('다음 수업이 24시간 안일 때만 사전 체크 카드 정보를 준다', async () => {
  const soon = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  const lessonId = await seedLesson(db, { trainer: trainerA, member: memberA, startsAt: soon });
  const empty = await openLoop(plan.token);
  assert.equal(empty.nextLesson.id, lessonId);
  assert.equal(empty.nextLesson.precheck, null);

  await db.query(
    `UPDATE public.lessons SET precheck_condition = 'ok', precheck_pain = 4, prechecked_at = now() WHERE id = $1`,
    [lessonId],
  );
  const saved = await openLoop(plan.token);
  assert.deepEqual(
    { condition: saved.nextLesson.precheck.condition, pain: saved.nextLesson.precheck.pain },
    { condition: 'ok', pain: 4 },
  );
});

test('48시간 뒤 수업은 사전 체크 카드에 올리지 않는다', async () => {
  await seedLesson(db, {
    trainer: trainerA,
    member: memberA,
    startsAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
  });
  const result = await openLoop(plan.token);
  assert.equal(result.nextLesson, null);
});

test('원장 한마디와 최근 집 운동이 회원에게 보인다', async () => {
  await db.query(
    `INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, feel, request_id, reviewed_by, reviewed_at, trainer_comment)
     VALUES($2, $1, CURRENT_DATE, 'home', 'uneasy', gen_random_uuid(), $2, now(), '허리 조심하면서 해주세요')`,
    [plan.hw, trainerA],
  );
  const result = await openLoop(plan.token);
  assert.equal(result.trainerComment.text, '허리 조심하면서 해주세요');
  assert.equal(result.recent.length, 1);
  assert.equal(result.recent[0].feel, 'uneasy');
  assert.equal(result.recent[0].reviewed, true);
});

test('중단된 동작·회수·만료 토큰은 응답에서 빠지거나 거절된다', async () => {
  await db.query(`UPDATE public.homework_items SET stopped_on = CURRENT_DATE WHERE id = $1`, [plan.items[1]]);
  const stopped = await openLoop(plan.token);
  assert.equal(stopped.plan.items.length, 1);

  await db.query(`UPDATE public.homework SET revoked_at = now(), status = 'revoked' WHERE id = $1`, [plan.hw]);
  assert.equal((await openLoop(plan.token)).reason, 'revoked');

  await db.query(`UPDATE public.homework SET revoked_at = NULL, status = 'sent', token_expires_at = now() - interval '1 day' WHERE id = $1`, [plan.hw]);
  assert.equal((await openLoop(plan.token)).reason, 'expired');

  assert.equal((await openLoop('없는-토큰')).reason, 'not_found');
});

test('다른 회원·강사의 데이터는 읽히지 않는다 (토큰 범위 밖)', async () => {
  const other = await seedHomework(db, {
    trainer: trainerB,
    member: memberA,
    exercises: [ex1],
    createdDaysAgo: 1,
  });
  // trainerB 소유 숙제지만 토큰이 있으면 그 숙제 범위만 보인다 — 강사 정보는 응답에 없다.
  const result = await openLoop(other.token);
  assert.equal(result.success, true);
  assert.equal(result.plan.items.length, 1);
  assert.equal(JSON.stringify(result).includes(trainerB), false);
  assert.equal(JSON.stringify(result).includes('member_conditions'), false);
});
