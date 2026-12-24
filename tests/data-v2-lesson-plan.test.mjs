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
let ex1, ex2, ex3, previousPlan;

const uuid = () => crypto.randomUUID();
const dayOf = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value);

function planPayload(overrides = {}) {
  return {
    why: 'Synthetic reason for the week',
    token: `synthetic-plan-token-${uuid()}`,
    token_expires_at: new Date(Date.now() + 14 * 86400000).toISOString(),
    items: [{
      order_index: 1, name: 'Synthetic squat', cue: '', target_sets: 3, target_reps: '10회',
      effort_kind: 'reps', reps: 10,
      exercise_snapshot: { source: 'database', exercise_id: ex1, content_version: 1 },
      exercise_id: ex1, frequency_kind: 'daily', starts_on: today,
    }],
    ...overrides,
  };
}

const complete = (lesson, classItems, plan, request = uuid(), actor = trainerA) =>
  role(db, 'authenticated', actor, async () =>
    (await db.query('SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4::uuid) AS result',
      [lesson, JSON.stringify(classItems), plan === undefined ? null : JSON.stringify(plan), request])).rows[0].result);

before(async () => {
  // 이 파일은 옛 RPC 본문의 규칙을 검사한다. 외부 권한 회수(20261225000000)는 member-link-guard-db 에서 본다.
  db = await createDb({ upTo: '20261224164603_profiles_security_guard.sql' });
  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA, name: 'Synthetic A' });
  await seedMember(db, { id: memberB, trainer: trainerB, name: 'Synthetic B' });
  ex1 = await seedExercise(db, { name: 'Synthetic squat' });
  ex2 = await seedExercise(db, { name: 'Synthetic bridge' });
  ex3 = await seedExercise(db, { name: 'Synthetic plank' });
});

beforeEach(async () => {
  await db.exec(`TRUNCATE public.risk_alerts, public.workout_items, public.workouts,
    public.workout_requests, public.lesson_completion_requests, public.homework_submissions,
    public.homework_item_results, public.homework_logs, public.homework_items, public.homework CASCADE;
    TRUNCATE public.lessons CASCADE;
    UPDATE public.members SET package_remaining = package_total;`);
  previousPlan = await seedHomework(db, {
    trainer: trainerA, member: memberA, exercises: [ex2], createdDaysAgo: 14,
  });
  await db.query('UPDATE public.homework SET plan_state = $1, ends_on = $2 WHERE id = $3',
    ['active', null, previousPlan.hw]);
});

after(async () => { await db?.close(); });

test('complete_lesson_with_plan writes plan, lesson, class workout and ends the previous plan', async () => {
  const lesson = await seedLesson(db, {
    trainer: trainerA, member: memberA,
    startsAt: new Date(Date.now() - 30 * 60000).toISOString(), status: 'scheduled',
  });
  const plan = planPayload();
  const result = await complete(lesson, [
    { exercise_id: ex1, completed: true, done_reps: 10 },
    { exercise_id: ex3, completed: true, done_seconds: 40 },
  ], plan);

  assert.equal(result.success, true, JSON.stringify(result));
  assert.equal(result.packageRemaining, 9);
  assert.equal(result.plan.token, plan.token);
  assert.match(result.plan.message, /Synthetic A님, 오늘 수업 고생하셨습니다/);
  assert.match(result.plan.message, /\/h\//);
  assert.ok(result.workoutId);

  const lessonRow = (await db.query('SELECT status, completed_at FROM public.lessons WHERE id=$1', [lesson])).rows[0];
  assert.equal(lessonRow.status, 'completed');
  assert.ok(lessonRow.completed_at);
  assert.equal((await db.query('SELECT package_remaining FROM public.members WHERE id=$1', [memberA])).rows[0].package_remaining, 9);

  const workout = (await db.query('SELECT * FROM public.workouts')).rows;
  assert.equal(workout.length, 1);
  assert.equal(workout[0].kind, 'class');
  assert.equal(workout[0].coach_trainer_id, trainerA);
  assert.equal(workout[0].lesson_id, lesson);
  assert.equal(workout[0].homework_id, result.plan.id);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workout_items')).rows[0].n, 2);

  const created = (await db.query('SELECT * FROM public.homework WHERE id=$1', [result.plan.id])).rows[0];
  assert.equal(created.plan_state, 'active');
  assert.equal(created.lesson_id, lesson);
  assert.equal(created.member_id, memberA);
  const items = (await db.query(
    'SELECT exercise_id, frequency_kind, per_week, starts_on, order_index FROM public.homework_items WHERE homework_id=$1',
    [result.plan.id])).rows;
  assert.equal(items.length, 1);
  assert.equal(items[0].exercise_id, ex1);
  assert.equal(items[0].frequency_kind, 'daily');
  assert.equal(dayOf(items[0].starts_on), today);

  const old = (await db.query('SELECT plan_state, ends_on FROM public.homework WHERE id=$1', [previousPlan.hw])).rows[0];
  assert.equal(old.plan_state, 'ended');
  assert.equal(dayOf(old.ends_on), new Date(Date.now() + 9 * 3600 * 1000 - 86400000).toISOString().slice(0, 10));
});

test('complete_lesson_with_plan replays the same request without a second plan or workout', async () => {
  const lesson = await seedLesson(db, {
    trainer: trainerA, member: memberA, startsAt: new Date(Date.now() - 1 * 3600000).toISOString(),
  });
  const plan = planPayload();
  const request = uuid();
  const classItems = [{ exercise_id: ex1, completed: true }];
  const first = await complete(lesson, classItems, plan, request);
  assert.equal(first.success, true);

  const counts = async () => ({
    homework: (await db.query('SELECT count(*)::int AS n FROM public.homework')).rows[0].n,
    workouts: (await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n,
    requests: (await db.query('SELECT count(*)::int AS n FROM public.lesson_completion_requests')).rows[0].n,
    remaining: (await db.query('SELECT package_remaining FROM public.members WHERE id=$1', [memberA])).rows[0].package_remaining,
  });
  const beforeReplay = await counts();
  assert.deepEqual(await complete(lesson, classItems, plan, request), first);
  assert.deepEqual(await counts(), beforeReplay);
  assert.equal(beforeReplay.homework, 2);
  assert.equal(beforeReplay.workouts, 1);
  assert.equal(beforeReplay.remaining, 9);

  assert.deepEqual(await complete(lesson, [{ exercise_id: ex3 }], plan, request),
    { success: false, reason: 'request_payload_conflict' });
});

test('a bad class item or bad plan leaves the lesson, plan and package untouched', async () => {
  const lesson = await seedLesson(db, {
    trainer: trainerA, member: memberA, startsAt: new Date(Date.now() - 3600000).toISOString(),
  });
  const state = async () => ({
    lesson: (await db.query('SELECT status FROM public.lessons WHERE id=$1', [lesson])).rows[0].status,
    homework: (await db.query('SELECT count(*)::int AS n FROM public.homework')).rows[0].n,
    workouts: (await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n,
    remaining: (await db.query('SELECT package_remaining FROM public.members WHERE id=$1', [memberA])).rows[0].package_remaining,
    requests: (await db.query('SELECT count(*)::int AS n FROM public.lesson_completion_requests')).rows[0].n,
  });
  const before = await state();

  assert.deepEqual(await complete(lesson, [{ exercise_id: uuid() }], null),
    { success: false, reason: 'invalid_class_items' });
  assert.deepEqual(await complete(lesson, [{ exercise_id: ex1, pain_score: 5 }], null),
    { success: false, reason: 'pain_body_part_required' });
  const badPlan = planPayload({
    items: [{ order_index: 0, name: 'bad', target_sets: 3, target_reps: '10회', exercise_id: ex1 }],
  });
  assert.equal((await complete(lesson, [], badPlan)).success, false);
  assert.deepEqual(await state(), before);

  // 취소된 수업은 완료할 수 없다.
  await db.query("UPDATE public.lessons SET status='cancelled' WHERE id=$1", [lesson]);
  assert.deepEqual(await complete(lesson, [], null), { success: false, reason: 'invalid_status' });
  assert.deepEqual(await state(), { ...before, lesson: 'cancelled' });
});

test('a member with no plan and no new plan gets plan_required', async () => {
  const lesson = await seedLesson(db, {
    trainer: trainerB, member: memberB, startsAt: new Date(Date.now() - 3600000).toISOString(),
  });
  const result = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4::uuid) AS result',
      [lesson, '[]', null, uuid()])).rows[0].result);
  assert.deepEqual(result, { success: false, reason: 'plan_required' });
  assert.equal((await db.query('SELECT status FROM public.lessons WHERE id=$1', [lesson])).rows[0].status, 'scheduled');
  // 다른 강사의 수업은 보이지 않는다.
  const foreign = await complete(lesson, [], null, uuid(), trainerA);
  assert.deepEqual(foreign, { success: false, reason: 'lesson_not_found' });
});

test('legacy submit_homework_feedback_v2 mirrors into workouts without changing its response', async () => {
  const result = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.submit_homework_feedback_v2($1,$2::uuid[],$3,$4,$5::uuid) AS result',
      [previousPlan.token, [previousPlan.items[0]], 6, '합성 메모', uuid()])).rows[0].result);
  assert.equal(result.success, true);
  for (const key of ['submission_id', 'log_id', 'pain_log_id', 'status', 'result', 'opening_line', 'submitted_at', 'snapshot_hash']) {
    assert.ok(key in result, `missing legacy key ${key}`);
  }
  assert.equal('trainer' in result, false);

  const workouts = (await db.query('SELECT * FROM public.workouts')).rows;
  assert.equal(workouts.length, 1);
  assert.equal(workouts[0].kind, 'home');
  assert.equal(workouts[0].request_id, result.submission_id);
  assert.equal(dayOf(workouts[0].performed_on), today);
  const items = (await db.query('SELECT exercise_id, completed, pain_score, pain_body_part_id FROM public.workout_items')).rows;
  assert.deepEqual(items, [{ exercise_id: ex2, completed: true, pain_score: 6, pain_body_part_id: null }]);
});

test('submit_workout and a live pain event keep one day row', async () => {
  const submitted = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
      [previousPlan.token, today, JSON.stringify([{ exercise_id: ex2, completed: true }]), 'good', null, uuid()])).rows[0].result);
  assert.equal(submitted.success, true);

  const event = await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.report_homework_event($1,$2,$3,$4::text[],$5,$6,$7::uuid) AS result',
      [previousPlan.token, null, 'pain', ['무릎'], 9, null, uuid()])).rows[0].result);
  assert.equal(event.success, true);

  const workout = (await db.query('SELECT feel FROM public.workouts')).rows;
  assert.equal(workout.length, 1);
  assert.equal(workout[0].feel, 'hurt');
  assert.equal((await db.query('SELECT pain_score FROM public.workout_items')).rows[0].pain_score, 9);

  // 그날 운동 줄이 없으면 아파요 기록만 남고 운동 줄은 만들지 않는다.
  const other = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [ex1] });
  const before = (await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n;
  await role(db, 'anon', null, async () =>
    (await db.query('SELECT public.report_homework_event($1,$2,$3,$4::text[],$5,$6,$7::uuid) AS result',
      [other.token, null, 'pain', ['허리'], 5, null, uuid()])).rows[0].result);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, before);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.homework_logs WHERE homework_id=$1 AND kind='pain'", [other.hw])).rows[0].n, 1);
});

test('mirror triggers never break the member submission when the new tables reject a row', async () => {
  // 새 테이블 쪽 실패를 주입해도 기존 제출은 성공해야 한다.
  await db.exec(`CREATE OR REPLACE FUNCTION public.data_v2_fail_mirror() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'mirror failed'; END $$;
    CREATE TRIGGER data_v2_fail_mirror BEFORE INSERT ON public.workouts
    FOR EACH ROW EXECUTE FUNCTION public.data_v2_fail_mirror();`);
  try {
    const result = await role(db, 'anon', null, async () =>
      (await db.query('SELECT public.submit_homework_feedback_v2($1,$2::uuid[],$3,$4,$5::uuid) AS result',
        [previousPlan.token, [], 4, null, uuid()])).rows[0].result);
    assert.equal(result.success, true);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.homework_submissions')).rows[0].n, 1);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, 0);
  } finally {
    await db.exec('DROP TRIGGER data_v2_fail_mirror ON public.workouts');
  }
});
