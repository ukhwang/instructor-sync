import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import {
  createDb, role, seedExercise, seedHomework, seedLesson, seedMember, seedUsers,
} from './data-v2-fixture.mjs';

let db;
const trainerA = '00000000-0000-4000-8000-00000000000a';
const trainerB = '00000000-0000-4000-8000-00000000000b';
const memberA = '00000000-0000-4000-8000-00000000010a';
const memberB = '00000000-0000-4000-8000-00000000010b';
const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const yesterday = new Date(Date.now() + 9 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
let ex1, ex2, ex3, plan;

const uuid = () => crypto.randomUUID();

async function submit(items, options = {}) {
  const payload = options.items ?? items;
  const result = (await db.query(
    'SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
    [options.token ?? plan.token, options.day ?? today, payload, options.feel ?? 'good',
      options.note ?? null, options.request ?? uuid()],
  )).rows[0].result;
  return result;
}
const anon = (work) => role(db, 'anon', null, work);

before(async () => {
  // 이 파일은 옛 RPC 본문의 규칙을 검사한다. 외부 권한 회수(20261225000000)는 member-link-guard-db 에서 본다.
  db = await createDb({ upTo: '20261224164603_profiles_security_guard.sql' });
  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA, name: 'Synthetic A' });
  await seedMember(db, { id: memberB, trainer: trainerB, name: 'Synthetic B' });
  ex1 = await seedExercise(db, { name: 'Synthetic squat', measureUnit: 'deg', betterDirection: 'up', isAssessment: true });
  ex2 = await seedExercise(db, { name: 'Synthetic bridge' });
  ex3 = await seedExercise(db, { name: 'Synthetic plank' });
});

beforeEach(async () => {
  await db.exec(`TRUNCATE public.risk_alerts, public.workout_items, public.workouts,
    public.workout_requests, public.lesson_completion_requests, public.homework_submissions,
    public.homework_item_results, public.homework_logs, public.homework_items, public.homework CASCADE;
    TRUNCATE public.lessons CASCADE;
    TRUNCATE public.member_conditions;`);
  plan = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [ex1, ex2], createdDaysAgo: 5 });
});

after(async () => { await db?.close(); });

test('submit_workout records one day row with item details and replays idempotently', async () => {
  const request = uuid();
  const items = [
    { exercise_id: ex1, completed: true, done_sets: 3, done_reps: 10, measured_value: 95 },
    { exercise_id: ex2, completed: false },
  ];
  const first = await anon(() => submit(items, { request, feel: 'uneasy', note: '  무릎이 조금 뻐근  ' }));
  assert.equal(first.success, true);
  assert.equal(first.workout.performedOn, today);
  assert.equal(first.workout.kind, 'home');
  assert.equal(first.workout.feel, 'uneasy');
  assert.equal(first.items.length, 2);
  assert.deepEqual(first.alerts, []);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, 1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workout_items')).rows[0].n, 2);
  assert.equal((await db.query('SELECT member_note FROM public.workouts')).rows[0].member_note, '무릎이 조금 뻐근');

  const snapshot = async () => ({
    workouts: (await db.query('SELECT * FROM public.workouts ORDER BY id')).rows,
    items: (await db.query('SELECT * FROM public.workout_items ORDER BY exercise_id')).rows,
    alerts: (await db.query('SELECT * FROM public.risk_alerts ORDER BY id')).rows,
    requests: (await db.query('SELECT count(*)::int AS n FROM public.workout_requests')).rows[0].n,
  });
  const beforeReplay = await snapshot();
  assert.deepEqual(await anon(() => submit(items, { request, feel: 'uneasy', note: '무릎이 조금 뻐근' })), first);
  assert.deepEqual(await snapshot(), beforeReplay);

  assert.deepEqual(await anon(() => submit(items, { request, feel: 'hurt' })),
    { success: false, reason: 'request_payload_conflict' });
  assert.deepEqual(await snapshot(), beforeReplay);
  // 같은 요청 ID 라도 숙제가 다르면 별개다.
  const other = await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [ex1] });
  const otherResult = await anon(() => submit([{ exercise_id: ex1 }], { token: other.token, request }));
  assert.equal(otherResult.success, true);
});

test('same day resubmission replaces the day record instead of adding a row', async () => {
  await anon(() => submit([{ exercise_id: ex1, completed: true }, { exercise_id: ex2, completed: true }]));
  const second = await anon(() => submit([{ exercise_id: ex1, completed: false, done_reps: 5 }], { feel: 'hurt' }));
  assert.equal(second.success, true);
  const rows = (await db.query('SELECT exercise_id, completed FROM public.workout_items ORDER BY exercise_id')).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].completed, false);
  assert.equal((await db.query('SELECT feel FROM public.workouts')).rows[0].feel, 'hurt');
});

for (const [label, setup, token, reason] of [
  ['unknown', null, 'no-such-token', 'not_found'],
  ['expired', "UPDATE public.homework SET token_expires_at = now() - interval '1 second'", 'plan', 'expired'],
  ['revoked', 'UPDATE public.homework SET revoked_at = now()', 'plan', 'revoked'],
]) test(`${label} token is rejected before any write`, async () => {
  if (setup) await db.exec(setup);
  const result = await anon(() => submit([{ exercise_id: ex1 }], { token: token === 'plan' ? plan.token : token }));
  assert.deepEqual(result, { success: false, reason });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, 0);
});

test('plan membership, pain evidence and input ranges are enforced', async () => {
  for (const [payload, reason] of [
    [[{ exercise_id: ex3 }], 'exercise_not_in_plan'],
    [[], 'invalid_items'],
    [[{ exercise_id: ex1 }, { exercise_id: ex1 }], 'invalid_items'],
    [[{ exercise_id: ex1, pain_score: 5 }], 'pain_body_part_required'],
    [[{ exercise_id: ex1, pain_score: 5, pain_body_part_id: 'synthetic' }], 'invalid_body_part'],
    [[{ exercise_id: ex1, pain_score: 11, pain_body_part_id: 'knee' }], 'invalid_items'],
    [[{ exercise_id: ex1, done_sets: 120 }], 'invalid_items'],
    [[{ exercise_id: ex1, measured_value: 'abc' }], 'invalid_items'],
  ]) {
    const result = await anon(() => submit(payload));
    assert.deepEqual(result, { success: false, reason }, JSON.stringify(payload));
  }
  assert.deepEqual(await anon(() => submit([{ exercise_id: ex1 }], { day: '2099-01-01' })),
    { success: false, reason: 'invalid_performed_on' });
  assert.deepEqual(await anon(() => submit([{ exercise_id: ex1 }], { day: '2000-01-01' })),
    { success: false, reason: 'invalid_performed_on' });
  assert.deepEqual(await anon(() => submit([{ exercise_id: ex1 }], { feel: 'angry' })),
    { success: false, reason: 'invalid_feel' });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, 0);

  // 중단된 항목은 플랜 밖 동작이다.
  await db.query(`UPDATE public.homework_items SET stopped_on = $1 WHERE exercise_id = $2`, [today, ex2]);
  assert.deepEqual(await anon(() => submit([{ exercise_id: ex2 }])),
    { success: false, reason: 'exercise_not_in_plan' });
  // 어제 날짜는 중단 이전이므로 허용된다.
  assert.equal((await anon(() => submit([{ exercise_id: ex2 }], { day: yesterday }))).success, true);
});

test('risk alerts fire for pain >= 7, a +3 jump and numbness exactly once', async () => {
  // 직전 통증: 어제 같은 부위 4점
  const seedWorkout = async (day, score) => {
    const workout = (await db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
      VALUES($1,$2,$3::date,'home',gen_random_uuid()) RETURNING id`, [trainerA, plan.hw, day])).rows[0].id;
    await db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_score, pain_body_part_id)
      VALUES($1,$2,$3,'knee')`, [workout, ex1, score]);
  };
  await seedWorkout(yesterday, 4);

  const result = await anon(() => submit([{ exercise_id: ex1, completed: true, pain_score: 7, pain_body_part_id: 'knee', numbness: true }]));
  assert.equal(result.success, true);
  const reasons = (await db.query('SELECT reason FROM public.risk_alerts ORDER BY reason')).rows.map((row) => row.reason);
  assert.deepEqual(reasons, ['numbness', 'pain_high', 'pain_jump']);

  // 같은 날 다시 제출해도 같은 사유는 한 번만.
  await anon(() => submit([{ exercise_id: ex1, completed: true, pain_score: 8, pain_body_part_id: 'knee', numbness: true }]));
  const again = (await db.query('SELECT count(*)::int AS n FROM public.risk_alerts')).rows[0].n;
  assert.equal(again, 3);

  // 6점 이하이고 저림이 없으면 알림 없음.
  await db.query('DELETE FROM public.risk_alerts');
  await db.query('DELETE FROM public.workouts WHERE performed_on = $1', [yesterday]);
  await seedWorkout(yesterday, 6);
  const low = await anon(() => submit([{ exercise_id: ex1, pain_score: 6, pain_body_part_id: 'knee' }], { day: today }));
  assert.deepEqual(low.alerts, []);
});

test('ack_risk_alert is owner-only and idempotent', async () => {
  await anon(() => submit([{ exercise_id: ex1, pain_score: 9, pain_body_part_id: 'knee' }]));
  const alert = (await db.query('SELECT id FROM public.risk_alerts')).rows[0].id;

  const denied = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT public.ack_risk_alert($1,$2) AS result', [alert, null])).rows[0].result);
  assert.deepEqual(denied, { success: false, reason: 'alert_not_found' });

  const ack = (actor) => role(db, 'authenticated', actor, async () =>
    (await db.query('SELECT public.ack_risk_alert($1,$2) AS result', [alert, '상담 안내함'])).rows[0].result);
  const first = await ack(trainerA);
  assert.equal(first.success, true);
  assert.equal(first.replayed, false);
  const stored = (await db.query('SELECT acked_at, ack_note FROM public.risk_alerts')).rows[0];
  assert.ok(stored.acked_at);
  assert.equal(stored.ack_note, '상담 안내함');
  const replay = await ack(trainerA);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.alert.ackedAt, first.alert.ackedAt);
});

test('review_workouts confirms only own workouts and keeps the first review time', async () => {
  await anon(() => submit([{ exercise_id: ex1 }, { exercise_id: ex2 }]));
  await anon(() => submit([{ exercise_id: ex1 }], { day: yesterday }));
  const ids = (await db.query('SELECT id FROM public.workouts ORDER BY performed_on')).rows.map((row) => row.id);

  const denied = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT public.review_workouts($1::uuid[],$2,$3::uuid) AS result',
      [ids, null, uuid()])).rows[0].result);
  assert.deepEqual(denied, { success: false, reason: 'workout_not_found' });

  const review = (payload) => role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT public.review_workouts($1::uuid[],$2,$3::uuid) AS result',
      [payload, '잘하셨어요', uuid()])).rows[0].result);
  const first = await review(ids);
  assert.equal(first.success, true);
  assert.equal(first.reviewedCount, 2);
  assert.equal(first.alreadyReviewed, 0);
  const reviewedAt = (await db.query('SELECT reviewed_at FROM public.workouts ORDER BY performed_on')).rows;
  assert.ok(reviewedAt.every((row) => row.reviewed_at));

  const replay = await review(ids);
  assert.equal(replay.alreadyReviewed, 2);
  const after = (await db.query('SELECT reviewed_at FROM public.workouts ORDER BY performed_on')).rows;
  assert.deepEqual(after, reviewedAt);
  assert.deepEqual(await role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT public.review_workouts($1::uuid[],$2,$3::uuid) AS result', [[], null, uuid()])).rows[0].result),
  { success: false, reason: 'invalid_workout_ids' });
});

test('member conditions are appended, updated and resolved without deletion', async () => {
  const upsert = (payload) => role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT public.upsert_member_condition($1,$2,$3,$4,$5,$6,$7,$8) AS result',
      [memberA, payload.body, payload.kind ?? 'pain', payload.severity ?? 'moderate', payload.side ?? null,
        payload.started ?? yesterday, null, uuid()])).rows[0].result);

  const first = await upsert({ body: 'knee', side: 'L' });
  assert.equal(first.success, true);
  assert.equal(first.condition.seq, 1);
  const second = await upsert({ body: 'knee', side: 'L', severity: 'severe' });
  assert.equal(second.replayed, false);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.member_conditions')).rows[0].n, 1);
  assert.equal(second.condition.severity, 'severe');

  const other = await upsert({ body: 'lower_back', kind: 'rom_limit', severity: 'mild' });
  assert.equal(other.condition.seq, 2);

  const denied = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT public.upsert_member_condition($1,$2,$3,$4,$5,$6,$7,$8) AS result',
      [memberA, 'knee', 'pain', 'mild', null, yesterday, null, uuid()])).rows[0].result);
  assert.deepEqual(denied, { success: false, reason: 'member_not_found' });

  const resolve = (id, day) => role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT public.resolve_member_condition($1,$2,$3) AS result', [id, day, uuid()])).rows[0].result);
  const resolved = await resolve(first.condition.id, today);
  assert.equal(resolved.success, true);
  assert.equal(resolved.condition.resolved_on, today);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.member_conditions')).rows[0].n, 2);
  const replayResolve = await resolve(first.condition.id, yesterday);
  assert.equal(replayResolve.replayed, true);
  assert.equal(replayResolve.condition.resolved_on, today);
});

test('stop_plan_item keeps the first stop date and only touches own plans', async () => {
  const stop = (id, day, actor = trainerA) => role(db, 'authenticated', actor, async () =>
    (await db.query('SELECT public.stop_plan_item($1,$2,$3) AS result', [id, day, uuid()])).rows[0].result);
  const first = await stop(plan.items[0], today);
  assert.equal(first.success, true);
  assert.equal(first.item.stoppedOn, today);
  const replay = await stop(plan.items[0], yesterday);
  assert.equal(replay.replayed, true);
  assert.equal(replay.item.stoppedOn, today);
  assert.deepEqual(await stop(plan.items[0], today, trainerB),
    { success: false, reason: 'homework_item_not_found' });
});

test('save_lesson_precheck targets the nearest upcoming lesson and stays idempotent', async () => {
  const lesson = await seedLesson(db, {
    trainer: trainerA, member: memberA,
    startsAt: new Date(Date.now() + 2 * 3600 * 1000).toISOString(), status: 'scheduled',
  });
  const later = await seedLesson(db, {
    trainer: trainerA, member: memberA,
    startsAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(), status: 'scheduled',
  });
  await seedLesson(db, {
    trainer: trainerA, member: memberA,
    startsAt: new Date(Date.now() - 3600 * 1000).toISOString(), status: 'completed',
  });

  const save = (payload) => anon(async () =>
    (await db.query('SELECT public.save_lesson_precheck($1,$2,$3,$4) AS result',
      [plan.token, payload.condition, payload.pain, uuid()])).rows[0].result);
  const first = await save({ condition: 'ok', pain: 4 });
  assert.equal(first.success, true);
  assert.equal(first.lesson_id, lesson);
  assert.equal(first.condition, 'ok');
  assert.equal(first.pain, 4);
  const stored = (await db.query('SELECT precheck_condition, precheck_pain, prechecked_at FROM public.lessons WHERE id=$1',
    [lesson])).rows[0];
  assert.equal(stored.precheck_condition, 'ok');
  assert.equal(stored.precheck_pain, 4);

  const replay = await save({ condition: 'ok', pain: 4 });
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.prechecked_at, first.prechecked_at);
  const changed = await save({ condition: 'bad', pain: 8 });
  assert.equal(changed.replayed, false);
  assert.equal((await db.query('SELECT precheck_condition FROM public.lessons WHERE id=$1', [lesson])).rows[0].precheck_condition, 'bad');
  assert.equal((await db.query('SELECT prechecked_at FROM public.lessons WHERE id=$1', [later])).rows[0].prechecked_at, null);

  assert.deepEqual(await save({ condition: 'angry' }), { success: false, reason: 'invalid_condition' });
  assert.deepEqual(await save({ condition: 'ok', pain: 11 }), { success: false, reason: 'invalid_pain' });

  const lonely = await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [ex1] });
  assert.deepEqual(await anon(async () =>
    (await db.query('SELECT public.save_lesson_precheck($1,$2,$3,$4) AS result',
      [lonely.token, 'good', null, uuid()])).rows[0].result),
  { success: false, reason: 'no_upcoming_lesson' });
});
