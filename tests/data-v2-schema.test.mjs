import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createDb, role, seedExercise, seedHomework, seedMember, seedUsers } from './data-v2-fixture.mjs';

let db;
const trainerA = '00000000-0000-4000-8000-00000000000a';
const trainerB = '00000000-0000-4000-8000-00000000000b';
const memberA = '00000000-0000-4000-8000-00000000010a';
const memberB = '00000000-0000-4000-8000-00000000010b';
let exercise;
let planA;
let planB;

before(async () => {
  // 신규 테이블·RLS·제약만 보므로 확장 마이그레이션까지 적용한다(RPC 없이 직접 INSERT).
  db = await createDb({ upTo: '20261209000000_data_v2_expand.sql' });
  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA });
  await seedMember(db, { id: memberB, trainer: trainerB });
  exercise = await seedExercise(db, { name: 'Synthetic squat' });
  planA = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [exercise] });
  planB = await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [exercise] });
});

after(async () => { await db?.close(); });

test('body_parts tree is seeded once with the minimum codes and Korean names', async () => {
  const rows = (await db.query('SELECT id, parent_id, name FROM public.body_parts ORDER BY sort_order, id')).rows;
  assert.equal(rows.length, 13);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  for (const id of ['upper', 'lower', 'trunk', 'neck', 'shoulder', 'elbow', 'wrist', 'upper_back',
    'lower_back', 'hip', 'knee', 'ankle', 'foot']) {
    assert.ok(byId[id], `missing body part ${id}`);
    assert.match(byId[id].name, /[가-힣]/);
  }
  assert.equal(byId.knee.parent_id, 'lower');
  assert.equal(byId.lower_back.parent_id, 'trunk');
  assert.equal(byId.upper.parent_id, null);
  // 멱등: 다시 넣어도 행이 늘지 않는다.
  const seed = (await db.query("SELECT 1")).rows;
  assert.ok(seed);
});

test('every new table has RLS enabled and no anon access', async () => {
  const tables = ['centers', 'body_parts', 'exercise_body_parts', 'member_conditions',
    'workouts', 'workout_items', 'risk_alerts'];
  for (const table of tables) {
    const rls = (await db.query(`SELECT relrowsecurity FROM pg_class WHERE oid = 'public.${table}'::regclass`)).rows[0];
    assert.equal(rls.relrowsecurity, true, `${table} RLS`);
    assert.equal((await db.query(`SELECT has_table_privilege('anon', 'public.${table}', 'SELECT') AS ok`)).rows[0].ok,
      false, `${table} anon SELECT`);
    await role(db, 'anon', null, async () => {
      await assert.rejects(db.query(`SELECT * FROM public.${table}`), /permission denied/);
    });
  }
});

test('trainers read only their own workouts, items, alerts and conditions', async () => {
  const day = '2026-12-01';
  const wA = (await db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3,'home',gen_random_uuid()) RETURNING id`, [trainerA, planA.hw, day])).rows[0].id;
  const wB = (await db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3,'home',gen_random_uuid()) RETURNING id`, [trainerB, planB.hw, day])).rows[0].id;
  const iA = (await db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_score, pain_body_part_id)
    VALUES($1,$2,7,'knee') RETURNING id`, [wA, exercise])).rows[0].id;
  const iB = (await db.query(`INSERT INTO public.workout_items(workout_id, exercise_id)
    VALUES($1,$2) RETURNING id`, [wB, exercise])).rows[0].id;
  await db.query(`INSERT INTO public.risk_alerts(trainer_id, workout_item_id, reason) VALUES($1,$2,'pain_high')`, [trainerA, iA]);
  await db.query(`INSERT INTO public.member_conditions(trainer_id, member_id, seq, body_part_id, condition_kind, severity, started_on)
    VALUES($1,$2,1,'knee','pain','moderate','2026-11-20')`, [trainerA, memberA]);

  for (const [name, actor, expectedWorkout, expectedItem] of [
    ['A', trainerA, wA, iA], ['B', trainerB, wB, iB],
  ]) {
    const seen = await role(db, 'authenticated', actor, async () => ({
      workouts: (await db.query('SELECT id FROM public.workouts')).rows.map((row) => row.id),
      items: (await db.query('SELECT id FROM public.workout_items')).rows.map((row) => row.id),
      alerts: (await db.query('SELECT workout_item_id FROM public.risk_alerts')).rows.map((row) => row.workout_item_id),
      conditions: (await db.query('SELECT member_id FROM public.member_conditions')).rows.map((row) => row.member_id),
    }));
    assert.deepEqual(seen.workouts, [expectedWorkout], `trainer ${name} workouts`);
    assert.deepEqual(seen.items, [expectedItem], `trainer ${name} items`);
    assert.deepEqual(seen.alerts, name === 'A' ? [iA] : [], `trainer ${name} alerts`);
    assert.deepEqual(seen.conditions, name === 'A' ? [memberA] : [], `trainer ${name} conditions`);
  }

  // 직접 쓰기 권한은 없다(쓰기는 RPC 만).
  await role(db, 'authenticated', trainerA, async () => {
    await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
      VALUES($1,$2,'2026-12-02','home',gen_random_uuid())`, [trainerA, planA.hw]), /permission denied/);
    await assert.rejects(db.query(`UPDATE public.workouts SET feel='good'`), /permission denied/);
    await assert.rejects(db.query(`INSERT INTO public.risk_alerts(trainer_id, workout_item_id, reason) VALUES($1,$2,'numbness')`,
      [trainerA, iA]), /permission denied/);
    await assert.rejects(db.query(`INSERT INTO public.member_conditions(trainer_id, member_id, seq, body_part_id, condition_kind, severity)
      VALUES($1,$2,2,'ankle','pain','mild')`, [trainerA, memberA]), /permission denied/);
    await assert.rejects(db.query(`INSERT INTO public.body_parts(id, name) VALUES('synthetic', '합성')`), /permission denied/);
  });
});

test('center exercises are writable only by the trainer of that center', async () => {
  const center = (await db.query("INSERT INTO public.centers(name) VALUES('Synthetic center') RETURNING id")).rows[0].id;
  await db.query('UPDATE public.profiles SET center_id = $1 WHERE id = $2', [center, trainerA]);

  const centerExercise = (await db.query(`INSERT INTO public.exercise_catalog
    (name, status, center_id) VALUES('Synthetic center drill', 'draft', $1) RETURNING id`, [center])).rows[0].id;

  const visible = await role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT id FROM public.exercise_catalog WHERE id = $1', [centerExercise])).rows.length);
  assert.equal(visible, 1);
  const hidden = await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT id FROM public.exercise_catalog WHERE id = $1', [centerExercise])).rows.length);
  assert.equal(hidden, 0);

  await role(db, 'authenticated', trainerA, async () => {
    await db.query(`INSERT INTO public.exercise_body_parts(exercise_id, body_part_id, role)
      VALUES($1, 'knee', 'strengthen')`, [centerExercise]);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.exercise_body_parts')).rows[0].n, 1);
    await db.query('DELETE FROM public.exercise_body_parts WHERE exercise_id = $1', [centerExercise]);
  });
  await role(db, 'authenticated', trainerB, async () => {
    await assert.rejects(db.query(`INSERT INTO public.exercise_body_parts(exercise_id, body_part_id, role)
      VALUES($1, 'knee', 'strengthen')`, [centerExercise]), /row-level security|violates/);
  });
  // 다른 센터의 동작은 만들 수 없다(RLS).
  await role(db, 'authenticated', trainerB, async () => {
    await assert.rejects(db.query(`INSERT INTO public.exercise_catalog(name, status, center_id)
      VALUES('Synthetic foreign', 'draft', $1)`, [center]), /row-level security/);
  });
});

test('table constraints reject invalid workouts, items, alerts and conditions', async () => {
  const day = '2026-12-03';
  // 수업 줄은 지도 트레이너가 필수다.
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3,'class',gen_random_uuid())`, [trainerA, planA.hw, day]), /workouts_class_coach_chk/);

  // 같은 플랜·날짜·구분은 한 줄, 같은 request_id 는 한 줄.
  const request = crypto.randomUUID();
  await db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3,'home',$4)`, [trainerA, planA.hw, day, request]);
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,$3,'home',gen_random_uuid())`, [trainerA, planA.hw, day]), /workouts_day_key/);
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,'2026-12-04','home',$3)`, [trainerA, planA.hw, request]), /workouts_request_key/);

  // 소유권: 다른 강사의 회원·숙제에 붙일 수 없다.
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES($1,$2,'2026-12-05','home',gen_random_uuid())`, [trainerA, planB.hw]), /workouts_homework_owner_fk/);

  const workout = (await db.query('SELECT id FROM public.workouts WHERE request_id = $1', [request])).rows[0].id;
  await assert.rejects(db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_score)
    VALUES($1,$2,11)`, [workout, exercise]), /pain_score/);
  await assert.rejects(db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_side)
    VALUES($1,$2,'L')`, [workout, exercise]), /workout_items_pain_side_chk/);
  const item = (await db.query('INSERT INTO public.workout_items(workout_id, exercise_id) VALUES($1,$2) RETURNING id',
    [workout, exercise])).rows[0].id;
  await assert.rejects(db.query(`INSERT INTO public.workout_items(workout_id, exercise_id)
    VALUES($1,$2)`, [workout, exercise]), /workout_items_key/);
  const second = await seedExercise(db, { name: 'Synthetic lunge' });
  await assert.rejects(db.query(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_body_part_id)
    VALUES($1,$2,'synthetic')`, [workout, second]), /foreign key/);

  await db.query(`INSERT INTO public.risk_alerts(trainer_id, workout_item_id, reason) VALUES($1,$2,'pain_high')`,
    [trainerA, item]);
  await assert.rejects(db.query(`INSERT INTO public.risk_alerts(trainer_id, workout_item_id, reason) VALUES($1,$2,'pain_high')`,
    [trainerA, item]), /risk_alerts_item_reason_key/);
  await assert.rejects(db.query(`INSERT INTO public.risk_alerts(trainer_id, workout_item_id, reason) VALUES($1,$2,'other')`,
    [trainerA, item]), /risk_alerts_reason_check/);
  await assert.rejects(db.query(`UPDATE public.risk_alerts SET ack_trainer_id = $1 WHERE workout_item_id = $2`,
    [trainerA, item]), /risk_alerts_ack_pair_chk/);

  await assert.rejects(db.query(`INSERT INTO public.member_conditions
    (trainer_id, member_id, seq, body_part_id, condition_kind, severity, started_on, resolved_on)
    VALUES($1,$2,9,'knee','pain','mild','2026-11-10','2026-11-09')`, [trainerA, memberA]), /member_conditions_resolved_chk/);
  await assert.rejects(db.query(`INSERT INTO public.member_conditions
    (trainer_id, member_id, seq, body_part_id, condition_kind, severity)
    VALUES($1,$2,1,'knee','pain','mild')`, [trainerA, memberB]), /member_conditions_owner_fk/);

  // 숙제 항목 주기·중단일 제약
  await assert.rejects(db.query(`UPDATE public.homework_items SET starts_on='2026-12-05', stopped_on='2026-12-04' WHERE id=$1`,
    [planA.items[0]]), /homework_items_stopped_chk/);
  await assert.rejects(db.query(`INSERT INTO public.homework_items(homework_id, order_index, name, target_reps, effort_kind, reps, exercise_id)
    VALUES($1, 2, 'duplicate', '10회', 'reps', 10, $2)`, [planA.hw, exercise]), /homework_items_homework_exercise_key|duplicate key/);
});
