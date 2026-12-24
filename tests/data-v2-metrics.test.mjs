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
const emptyMember = '00000000-0000-4000-8000-00000000010c';

const dstr = (date) => date.toISOString().slice(0, 10);
const addDays = (date, n) => new Date(date.getTime() + n * 86400000);
const todayDate = new Date(`${dstr(new Date(Date.now() + 9 * 3600 * 1000))}T00:00:00Z`);
const monday = addDays(todayDate, -(((todayDate.getUTCDay() + 6) % 7)));
const from = addDays(monday, -14);       // 테스트 기간 시작(월요일, 2주 전)
const today = todayDate;

let ex1, ex2, plan;

const metrics = (member = memberA, range = {}) => role(db, 'authenticated', trainerA, async () =>
  (await db.query('SELECT public.get_member_renewal_metrics($1,$2::date,$3::date) AS result',
    [member, range.from ?? dstr(from), range.to ?? dstr(today)])).rows[0].result);

async function day({ date, kind = 'home', exercises }) {
  const workout = (await db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3::date,$4,gen_random_uuid()) RETURNING id`, [trainerA, plan.hw, date, kind])).rows[0].id;
  for (const entry of exercises) {
    await db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, completed, measured_value,
      pain_body_part_id, pain_score) VALUES($1,$2,$3,$4,$5,$6)`,
    [workout, entry.exercise, entry.completed ?? true, entry.measured ?? null,
      entry.part ?? null, entry.pain ?? null]);
  }
  return workout;
}

before(async () => {
  // 이 파일은 옛 RPC 본문의 규칙을 검사한다. 외부 권한 회수(20261225000000)는 member-link-guard-db 에서 본다.
  db = await createDb({ upTo: '20261224164603_profiles_security_guard.sql' });
  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA, name: 'Synthetic A' });
  await seedMember(db, { id: memberB, trainer: trainerB, name: 'Synthetic B' });
  await seedMember(db, { id: emptyMember, trainer: trainerA, name: 'Synthetic empty' });
  ex1 = await seedExercise(db, { name: '무릎 굽힘 ROM', measureUnit: 'deg', betterDirection: 'up', isAssessment: true });
  ex2 = await seedExercise(db, { name: 'Synthetic bridge' });
});

beforeEach(async () => {
  await db.exec(`TRUNCATE public.risk_alerts, public.workout_items, public.workouts,
    public.workout_requests, public.lesson_completion_requests, public.homework_submissions,
    public.homework_item_results, public.homework_logs, public.homework_items, public.homework CASCADE;
    TRUNCATE public.lessons CASCADE;`);
  plan = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [], createdDaysAgo: 30 });
  await db.query(`INSERT INTO public.homework_items
    (homework_id, order_index, name, target_reps, effort_kind, reps, exercise_id, frequency_kind, starts_on, stopped_on)
    VALUES($1,1,'daily item','10회','reps',10,$2,'daily',$3::date,$4::date) RETURNING id`,
  [plan.hw, ex1, dstr(from), dstr(addDays(from, 7))]);
  await db.query(`INSERT INTO public.homework_items
    (homework_id, order_index, name, target_reps, effort_kind, reps, exercise_id, frequency_kind, per_week, starts_on)
    VALUES($1,2,'weekly item','10회','reps',10,$2,'weekly_n',3,$3::date) RETURNING id`,
  [plan.hw, ex2, dstr(from)]);

  // 수행일: from, from+1, from+2 (완료), from+4 (미완료 → 이행 아님)
  await day({ date: dstr(from), exercises: [{ exercise: ex1, measured: 90, part: 'knee', pain: 7 }] });
  await day({ date: dstr(addDays(from, 1)), exercises: [{ exercise: ex1, part: 'knee', pain: 5 }] });
  await day({ date: dstr(addDays(from, 2)), exercises: [{ exercise: ex1, measured: 120, part: 'knee', pain: 4 }] });
  await day({ date: dstr(addDays(from, 3)), exercises: [{ exercise: ex2, part: 'lower_back', pain: 6 }] });
  await day({ date: dstr(addDays(from, 4)), exercises: [{ exercise: ex1, completed: false }] });

  await db.query(`UPDATE public.workouts SET reviewed_by = $1, reviewed_at = now(), trainer_comment = '확인'
    WHERE performed_on IN ($2::date, $3::date)`, [trainerA, dstr(from), dstr(addDays(from, 1))]);

  await seedLesson(db, { trainer: trainerA, member: memberA, startsAt: `${dstr(addDays(from, 1))}T10:00:00+09:00`, status: 'completed' });
  await seedLesson(db, { trainer: trainerA, member: memberA, startsAt: `${dstr(addDays(from, 2))}T10:00:00+09:00`, status: 'completed' });
  await seedLesson(db, { trainer: trainerA, member: memberA, startsAt: `${dstr(addDays(from, 3))}T10:00:00+09:00`, status: 'no_show' });
});

after(async () => { await db?.close(); });

test('planned days follow frequency_kind and count one per plan day', async () => {
  // 손계산: A(daily) from..from+7 = 8일, B(weekly_n 3) from부터 매주 3일 = from, +1, +2, +7, +8, +9
  //         합집합 = from..from+9 = 10일 (그중 기간 안: 전부)
  const planned = new Set();
  for (let i = 0; i <= 7; i += 1) planned.add(dstr(addDays(from, i)));
  for (let i = 0; i <= Math.round((today - from) / 86400000); i += 1) if (i % 7 < 3) planned.add(dstr(addDays(from, i)));
  const expected = [...planned].filter((d) => d >= dstr(from) && d <= dstr(today)).length;
  assert.ok(expected >= 10, `planned ${expected}`);

  const result = await metrics();
  assert.equal(result.success, true);
  assert.equal(result.adherence.planned, expected);
  assert.equal(result.adherence.done, 4);
  assert.equal(result.adherence.last4Weeks, Math.round((4 / expected) * 1000) / 1000);
});

test('pain change uses the most frequent body part and the recorded order', async () => {
  const result = await metrics();
  assert.equal(result.pain.primaryBodyPartId, 'knee');
  assert.equal(result.pain.first, 7);
  assert.equal(result.pain.latest, 4);
  assert.equal(result.pain.changeRate, -0.429);
  assert.deepEqual(result.pain.series, [
    { date: dstr(from), bodyPartId: 'knee', score: 7, kind: 'home' },
    { date: dstr(addDays(from, 1)), bodyPartId: 'knee', score: 5, kind: 'home' },
    { date: dstr(addDays(from, 2)), bodyPartId: 'knee', score: 4, kind: 'home' },
    { date: dstr(addDays(from, 3)), bodyPartId: 'lower_back', score: 6, kind: 'home' },
  ]);
});

test('weekly bars, attendance, measures and review count match hand calculations', async () => {
  const result = await metrics();
  const weekly = result.adherence.weekly;
  assert.equal(weekly.length, 8);
  const byWeek = Object.fromEntries(weekly.map((row) => [dstr(new Date(row.weekStart)), row]));
  assert.deepEqual(byWeek[dstr(from)], { weekStart: dstr(from), done: 4, planned: 7 });
  assert.deepEqual(byWeek[dstr(addDays(from, 7))], {
    weekStart: dstr(addDays(from, 7)), done: 0, planned: 3,
  });

  assert.deepEqual(result.attendance, { rate: 0.667, completed: 2, noShow: 1 });
  assert.equal(result.reviewedCount, 2);
  assert.equal(result.measures.length, 1);
  assert.equal(result.measures[0].name, '무릎 굽힘 ROM');
  assert.equal(result.measures[0].unit, 'deg');
  assert.equal(result.measures[0].betterDirection, 'up');
  assert.equal(result.measures[0].target, null);
  assert.deepEqual(result.measures[0].series, [
    { date: dstr(from), value: 90 },
    { date: dstr(addDays(from, 2)), value: 120 },
  ]);
});

test('an empty member returns a shaped response with null rates', async () => {
  const result = await metrics(emptyMember);
  assert.equal(result.success, true);
  assert.equal(result.pain.primaryBodyPartId, null);
  assert.equal(result.pain.first, null);
  assert.equal(result.pain.changeRate, null);
  assert.deepEqual(result.pain.series, []);
  assert.equal(result.adherence.planned, 0);
  assert.equal(result.adherence.last4Weeks, null);
  assert.equal(result.attendance.rate, null);
  assert.deepEqual(result.measures, []);
  assert.equal(result.reviewedCount, 0);
  assert.ok(Array.isArray(result.adherence.weekly));
});

test('metrics are owner-only and reject a reversed range', async () => {
  const foreign = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT public.get_member_renewal_metrics($1,NULL,NULL) AS result', [memberA])).rows[0].result);
  assert.deepEqual(foreign, { success: false, reason: 'member_not_found' });

  const reversed = await metrics(memberA, { from: dstr(today), to: dstr(from) });
  assert.deepEqual(reversed, { success: false, reason: 'invalid_range' });

  await role(db, 'anon', null, async () => {
    await assert.rejects(db.query('SELECT public.get_member_renewal_metrics($1,NULL,NULL)', [memberA]),
      /permission denied/);
  });
});
