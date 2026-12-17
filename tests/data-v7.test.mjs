// 데이터 v7 (ERD v7 · 19개 논리 테이블) 확장·규칙 테스트. 합성 데이터만 쓴다.
// 소유권 · 원자성 · 멱등성 · 권한 실패 · 롤백을 확인한다 (AGENTS.md 데이터 변경 검사).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import {
  applyMigration, createDb, migrations, role, seedExercise, seedHomework, seedLesson, seedMember, seedUsers,
} from './data-v2-fixture.mjs';

const trainerA = '00000000-0000-4000-8000-00000000000a';
const trainerB = '00000000-0000-4000-8000-00000000000b';
const trainerC = '00000000-0000-4000-8000-00000000000c';
const memberA = '00000000-0000-4000-8000-00000000010a';
const memberA2 = '00000000-0000-4000-8000-00000000020a';
const memberB = '00000000-0000-4000-8000-00000000010b';
const center1 = '00000000-0000-4000-8000-0000000c0001';
const center2 = '00000000-0000-4000-8000-0000000c0002';
const BEFORE_V7 = '20261209050000_revoke_anon_trainer_rpc.sql';
const EXPAND = '20261215000000_data_v7_expand.sql';
const RULES = '20261215010000_data_v7_rules.sql';
const rollback = (name) => readFileSync(new URL(`rollback/${name}`, migrations), 'utf8');

const uuid = () => crypto.randomUUID();
const seoulDay = (offsetDays = 0) => new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
const dayOf = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
const today = seoulDay(0);

let db;
const as = (actor, sql, params = []) => role(db, 'authenticated', actor, async () =>
  (await db.query(sql, params)).rows[0]?.result);
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

async function seedCenters(target) {
  await target.query(`INSERT INTO public.centers(id, name) VALUES ($1, 'Synthetic center 1'), ($2, 'Synthetic center 2')`,
    [center1, center2]);
  // auth.users 가입 트리거가 profiles 를 만들어 둔다
  await target.query('UPDATE public.profiles SET center_id = $2 WHERE id = $1', [trainerA, center1]);
  await target.query('UPDATE public.profiles SET center_id = $2 WHERE id = ANY($1::uuid[])', [[trainerB, trainerC], center2]);
}

before(async () => {
  db = await createDb();
  await seedUsers(db, trainerA, trainerB, trainerC);
  await seedCenters(db);
  await seedMember(db, { id: memberA, trainer: trainerA, name: 'Synthetic A' });
  await seedMember(db, { id: memberA2, trainer: trainerA, name: 'Synthetic A2' });
  await seedMember(db, { id: memberB, trainer: trainerB, name: 'Synthetic B' });
});
after(async () => { await db?.close(); });

// ── 1. 기존 데이터 위에 적용 (백필) ───────────────────────────────────────────
test('v7 expand backfills member_id, care state, condition progress and reviews on existing rows', async () => {
  const old = await createDb({ upTo: BEFORE_V7 });
  try {
    await seedUsers(old, trainerA);
    await seedMember(old, { id: memberA, trainer: trainerA });
    const hw = (await old.query(`INSERT INTO public.homework(trainer_id, member_id, token, token_expires_at, why, status)
      VALUES ($1, $2, 'synthetic-old-token', now() + interval '7 days', 'Synthetic', 'sent') RETURNING id`,
    [trainerA, memberA])).rows[0].id;
    await old.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id, reviewed_by, reviewed_at, trainer_comment)
      VALUES ($1, $2, current_date, 'home', gen_random_uuid(), $1, now(), 'Synthetic comment')`, [trainerA, hw]);
    await old.query(`INSERT INTO public.member_conditions(trainer_id, member_id, seq, body_part_id, condition_kind, severity, started_on, resolved_on)
      VALUES ($1, $2, 1, 'knee', 'pain', 'moderate', DATE '2026-11-01', DATE '2026-12-01'),
             ($1, $2, 2, 'neck', 'pain', 'mild', DATE '2026-11-10', NULL)`, [trainerA, memberA]);

    await applyMigration(old, EXPAND);
    await applyMigration(old, RULES);

    const w = (await old.query('SELECT member_id FROM public.workouts')).rows[0];
    assert.equal(w.member_id, memberA);
    const conds = (await old.query('SELECT seq, care_state, care_ended_on FROM public.member_conditions ORDER BY seq')).rows;
    assert.deepEqual(conds.map((c) => [c.seq, c.care_state, dayOf(c.care_ended_on)]),
      [[1, 'ended', '2026-12-01'], [2, 'active', null]]);
    const prog = (await old.query('SELECT assessed_on, severity FROM public.member_condition_progress ORDER BY assessed_on')).rows;
    assert.deepEqual(prog.map((p) => [dayOf(p.assessed_on), p.severity]), [['2026-11-01', 'moderate'], ['2026-11-10', 'mild']]);
    const review = (await old.query('SELECT reviewer_id, comment FROM public.workout_reviews')).rows;
    assert.deepEqual(review, [{ reviewer_id: trainerA, comment: 'Synthetic comment' }]);
  } finally {
    await old.close();
  }
});

// ── 2. 같은 회원 보장 (복합 FK) ───────────────────────────────────────────────
test('a workout cannot point at a lesson or plan of another member', async () => {
  const plan = await seedHomework(db, { trainer: trainerA, member: memberA });
  const otherLesson = await seedLesson(db, { trainer: trainerA, member: memberA2, startsAt: '2026-12-01T10:00:00+09:00' });
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, coach_trainer_id, lesson_id, request_id)
    VALUES ($1, $2, DATE '2026-12-01', 'class', $1, $3, gen_random_uuid())`, [trainerA, plan.hw, otherLesson]),
  /workouts_lesson_member_fk/);
  await assert.rejects(db.query(`INSERT INTO public.workouts(trainer_id, homework_id, member_id, performed_on, kind, request_id)
    VALUES ($1, $2, $3, DATE '2026-12-01', 'home', gen_random_uuid())`, [trainerA, plan.hw, memberA2]),
  /workouts_plan_member_fk/);
  // member_id 를 안 넘기면(지금 앱 RPC) 플랜의 회원으로 채워진다
  const ok = await one(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
    VALUES ($1, $2, DATE '2026-12-02', 'home', gen_random_uuid()) RETURNING member_id`, [trainerA, plan.hw]);
  assert.equal(ok.member_id, memberA);
});

// ── 3. 수업은 예약 1건 = 1줄, 숙제는 하루 1줄, 이전 플랜 종료일 ──────────────
test('two lessons on the same day give two class rows; the old plan never ends before its last record', async () => {
  const ex = await seedExercise(db, { name: `Synthetic class move ${uuid()}` });
  const oldPlan = await seedHomework(db, { trainer: trainerA, member: memberA2, exercises: [ex], createdDaysAgo: 10 });

  // 오늘 옛 플랜으로 숙제 기록 (회원 링크)
  const sub = (await db.query('SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
    [oldPlan.token, today, JSON.stringify([{ exercise_id: ex, completed: true }]), 'good', null, uuid()])).rows[0].result;
  assert.equal(sub.success, true, JSON.stringify(sub));
  const again = (await db.query('SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
    [oldPlan.token, today, JSON.stringify([{ exercise_id: ex, completed: true }]), 'uneasy', null, uuid()])).rows[0].result;
  assert.equal(again.success, true);
  assert.equal((await one(`SELECT count(*)::int n FROM public.workouts WHERE homework_id=$1 AND kind='home'`, [oldPlan.hw])).n, 1);

  const morning = new Date(Date.now() - 4 * 3600000);
  const evening = new Date(Date.now() - 1 * 3600000);
  const sameDay = seoulDay(0) === new Date(morning.getTime() + 9 * 3600000).toISOString().slice(0, 10);
  const l1 = await seedLesson(db, { trainer: trainerA, member: memberA2, startsAt: morning.toISOString() });
  const l2 = await seedLesson(db, { trainer: trainerA, member: memberA2, startsAt: evening.toISOString() });
  const complete = (lesson, plan) => as(trainerA,
    'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4::uuid) AS result',
    [lesson, JSON.stringify([{ exercise_id: ex, completed: true }]), plan ? JSON.stringify(plan) : null, uuid()]);

  const newPlan = {
    why: 'Synthetic next week', token: `synthetic-v7-${uuid()}`,
    token_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    items: [{ order_index: 1, name: 'Synthetic', cue: '', target_sets: 3, target_reps: '10회', effort_kind: 'reps', reps: 10,
      exercise_snapshot: { source: 'database', exercise_id: ex, content_version: 1 }, exercise_id: ex,
      frequency_kind: 'daily', starts_on: today }],
  };
  const r1 = await complete(l1, newPlan);
  assert.equal(r1.success, true, JSON.stringify(r1));
  const r2 = await complete(l2, null);
  assert.equal(r2.success, true, JSON.stringify(r2));
  assert.notEqual(r1.workoutId, r2.workoutId);
  const classes = await rows(`SELECT performed_on FROM public.workouts WHERE member_id=$1 AND kind='class'`, [memberA2]);
  assert.equal(classes.length, 2);
  if (sameDay) assert.equal(dayOf(classes[0].performed_on), dayOf(classes[1].performed_on));

  const old = await one('SELECT plan_state, ends_on FROM public.homework WHERE id=$1', [oldPlan.hw]);
  assert.equal(old.plan_state, 'ended');
  assert.equal(dayOf(old.ends_on), today, '오늘 기록이 있는 옛 플랜은 오늘까지 유지된다');
});

// ── 3-1. 흐름 시뮬레이션에서 찾은 규칙 두 개 ─────────────────────────────────
test('absent or postponed lessons cannot be closed and return invalid_status instead of throwing', async () => {
  const ex = await seedExercise(db, { name: `Synthetic absent move ${uuid()}` });
  await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [ex] });
  for (const [startsAt, status] of [['2026-11-03T10:00:00+09:00', 'absent'], ['2026-11-04T10:00:00+09:00', 'postponed']]) {
    const lesson = await seedLesson(db, { trainer: trainerB, member: memberB, startsAt });
    assert.equal((await as(trainerB, 'SELECT public.set_lesson_status($1,$2) AS result', [lesson, status])).success, true);
    const r = await as(trainerB, 'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4::uuid) AS result',
      [lesson, JSON.stringify([{ exercise_id: ex, completed: true }]), null, uuid()]);
    assert.deepEqual(r, { success: false, reason: 'invalid_status' }, status);
    assert.equal((await one('SELECT status FROM public.lessons WHERE id=$1', [lesson])).status, status);
  }
});

test('an old plan link cannot record days after that plan ended', async () => {
  const ex = await seedExercise(db, { name: `Synthetic old link move ${uuid()}` });
  const old = await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [ex], createdDaysAgo: 10 });
  await db.query(`UPDATE public.homework SET plan_state = 'ended', ends_on = $2::date WHERE id = $1`, [old.hw, seoulDay(-2)]);
  const submit = (day) => db.query('SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
    [old.token, day, JSON.stringify([{ exercise_id: ex, completed: true }]), 'good', null, uuid()]).then((r) => r.rows[0].result);
  assert.equal((await submit(seoulDay(-2))).success, true, '끝난 날까지는 기록 가능');
  assert.deepEqual(await submit(today), { success: false, reason: 'plan_ended' });
  assert.equal((await one(`SELECT count(*)::int n FROM public.workouts WHERE homework_id=$1`, [old.hw])).n, 1);
});

// ── 3-2. 링크는 플랜을 따라간다 · 정정된 기록의 알림 ───────────────────────────
test('an active plan link stays open; once the plan ends it closes seven days after the end date', async () => {
  const p = await seedHomework(db, { trainer: trainerB, member: memberB });
  await db.query(`UPDATE public.homework SET token_expires_at = now() + interval '3 days' WHERE id = $1`, [p.hw]);
  const exp = async () => (await one(`SELECT token_expires_at >= created_at + interval '180 days' AS long,
    (token_expires_at AT TIME ZONE 'Asia/Seoul')::text AS seoul FROM public.homework WHERE id = $1`, [p.hw]));
  assert.equal((await exp()).long, true, '진행 중이면 짧게 줄여도 180일 유지');
  await db.query(`UPDATE public.homework SET plan_state = 'ended', ends_on = DATE '2026-12-01' WHERE id = $1`, [p.hw]);
  assert.equal((await exp()).seoul, '2026-12-09 00:00:00', '종료일 + 7일 끝');
  await db.query(`UPDATE public.homework SET revoked_at = now(), token_expires_at = now() + interval '1 year' WHERE id = $1`, [p.hw]);
  assert.equal((await exp()).long, true, '회수된 링크는 트리거가 건드리지 않음');
});

test('correcting a pain or numbness entry marks its alert as corrected instead of deleting it', async () => {
  const ex = await seedExercise(db, { name: `Synthetic correction move ${uuid()}` });
  const p = await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [ex] });
  const submit = (item) => db.query('SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6::uuid) AS result',
    [p.token, today, JSON.stringify([{ exercise_id: ex, completed: true, ...item }]), 'hurt', null, uuid()]).then((r) => r.rows[0].result);
  assert.equal((await submit({ pain_score: 8, pain_body_part_id: 'knee', numbness: true })).success, true);
  const alerts = async () => (await rows(`SELECT r.reason, r.corrected_at IS NOT NULL AS corrected FROM public.risk_alerts r
    JOIN public.workout_items wi ON wi.id = r.workout_item_id JOIN public.workouts w ON w.id = wi.workout_id
    WHERE w.homework_id = $1 ORDER BY r.reason`, [p.hw]));
  assert.deepEqual(await alerts(), [{ reason: 'numbness', corrected: false }, { reason: 'pain_high', corrected: false }]);
  assert.equal((await submit({ pain_score: 3, pain_body_part_id: 'knee', numbness: false })).success, true);
  assert.deepEqual(await alerts(), [{ reason: 'numbness', corrected: true }, { reason: 'pain_high', corrected: true }], '지우지 않고 정정 표시');
  assert.equal((await submit({ pain_score: 9, pain_body_part_id: 'knee', numbness: false })).success, true);
  assert.deepEqual(await alerts(), [{ reason: 'numbness', corrected: true }, { reason: 'pain_high', corrected: false }], '다시 맞으면 표시 해제');
});

// ── 4. 통증 +3 알림은 5점 이상일 때만 ────────────────────────────────────────
test('a +3 pain rise raises pain_jump only when the new score is 5 or more', async () => {
  const ex = await seedExercise(db, { name: `Synthetic pain move ${uuid()}` });
  const plan = await seedHomework(db, { trainer: trainerA, member: memberA, exercises: [ex] });
  async function record(day, part, score) {
    const w = await one(`INSERT INTO public.workouts(trainer_id, homework_id, performed_on, kind, request_id)
      VALUES ($1, $2, $3::date, 'home', gen_random_uuid())
      ON CONFLICT (homework_id, performed_on) WHERE kind = 'home' DO UPDATE SET feel = NULL RETURNING id`, [trainerA, plan.hw, day]);
    const item = await one(`INSERT INTO public.workout_items(workout_id, exercise_id, pain_body_part_id, pain_score)
      VALUES ($1, $2, $3, $4) RETURNING id`, [w.id, ex, part, score]);
    await db.query('SELECT public.data_v2_raise_risk_alerts($1)', [item.id]);
    return (await rows('SELECT reason FROM public.risk_alerts WHERE workout_item_id=$1', [item.id])).map((r) => r.reason);
  }
  await record('2026-11-01', 'ankle', 1);
  assert.deepEqual(await record('2026-11-02', 'ankle', 4), [], '1 → 4 는 알림 없음');
  await record('2026-11-03', 'wrist', 2);
  assert.deepEqual(await record('2026-11-04', 'wrist', 5), ['pain_jump'], '2 → 5 는 알림');
});

// ── 5. 수업 예약 상태: 결석 · 연기 · 노쇼 자동 처리 ─────────────────────────
test('lessons accept absent and postponed, postponed frees the slot and past scheduled lessons become no-shows', async () => {
  const at = '2026-11-20T10:00:00+09:00';
  const l1 = await seedLesson(db, { trainer: trainerB, member: memberB, startsAt: at });
  const set = (id, status) => as(trainerB, 'SELECT public.set_lesson_status($1,$2) AS result', [id, status]);
  assert.equal((await set(l1, 'absent')).success, true);
  assert.equal((await as(trainerB, 'SELECT public.complete_lesson($1) AS result', [l1])).reason, 'invalid_status');
  assert.equal((await set(l1, 'postponed')).success, true);
  const l2 = await seedLesson(db, { trainer: trainerB, member: memberB, startsAt: at }); // 같은 시간, 연기된 칸 재사용
  assert.ok(l2);
  assert.equal((await set(l2, 'unknown')).reason, 'invalid_input');

  const past = await seedLesson(db, { trainer: trainerB, member: memberB, startsAt: '2026-11-25T10:00:00+09:00' });
  await assert.rejects(as(trainerB, 'SELECT public.data_v7_auto_no_show($1::date) AS result', ['2026-11-26']), /permission denied/);
  const n = (await db.query('SELECT public.data_v7_auto_no_show($1::date) AS n', ['2026-11-26'])).rows[0].n;
  assert.ok(n >= 2, '지난 예정 예약(l2, past)이 노쇼로');
  assert.equal((await one('SELECT status FROM public.lessons WHERE id=$1', [past])).status, 'no_show');
  assert.equal((await one('SELECT status FROM public.lessons WHERE id=$1', [l1])).status, 'postponed');
  assert.equal((await db.query('SELECT public.data_v7_auto_no_show($1::date) AS n', ['2026-11-26'])).rows[0].n, 0, '재실행은 0건');
});

// ── 6. 신체 측정 ────────────────────────────────────────────────────────────
test('body measurements are owner-only, one row per day and never in the future', async () => {
  const add = (actor, member, day, h, w) => as(actor,
    'SELECT public.add_member_body_measurement($1,$2::date,$3,$4) AS result', [member, day, h, w]);
  const first = await add(trainerA, memberA, '2026-11-01', 170.5, 65);
  assert.equal(first.success, true);
  assert.equal(first.measurement.seq, 1);
  assert.equal((await add(trainerA, memberA, '2026-11-01', 170.5, 65)).replayed, true);
  assert.equal((await add(trainerA, memberA, '2026-11-01', 170.5, 64)).measurement.seq, 1, '같은 날 수정');
  assert.equal((await add(trainerA, memberA, '2026-12-01', null, 63)).measurement.seq, 2);
  assert.equal((await add(trainerA, memberA, seoulDay(2), null, 63)).reason, 'invalid_date');
  assert.equal((await add(trainerA, memberA, '2026-12-02', null, null)).reason, 'invalid_value');
  assert.equal((await add(trainerB, memberA, '2026-12-02', null, 60)).reason, 'member_not_found');
  assert.equal((await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT count(*)::int n FROM public.member_body_measurements')).rows[0].n)), 0);
});

// ── 7. 몸 상태: 경과 쌓기 · 관리 상태 · 플랜 대상 ────────────────────────────
test('condition assessments accumulate, care can end, and ended conditions cannot become new plan targets', async () => {
  const upsert = (body, severity, started) => as(trainerA,
    'SELECT public.upsert_member_condition($1,$2,$3,$4,$5,$6,$7,$8) AS result',
    [memberA, body, 'pain', severity, null, started, null, uuid()]);
  const c1 = (await upsert('knee', 'mild', '2026-11-01')).condition.id;
  const c2 = (await upsert('hip', 'moderate', '2026-11-01')).condition.id;
  const assess = (id, sev, day, pain = null) => as(trainerA,
    'SELECT public.assess_member_condition($1,$2,$3::date,$4::smallint) AS result', [id, sev, day, pain]);

  assert.equal((await assess(c1, 'moderate', '2026-11-10', 4)).success, true);
  assert.equal((await assess(c1, 'severe', today, 6)).success, true);
  assert.equal((await assess(c1, 'mild', '2026-11-05')).success, true, '과거 평가 추가는 현재 값을 바꾸지 않음');
  assert.equal((await one('SELECT severity FROM public.member_conditions WHERE id=$1', [c1])).severity, 'severe');
  assert.equal((await assess(c1, 'mild', '2026-10-01')).reason, 'invalid_date', '시작일 이전');
  assert.equal((await assess(c1, 'mild', seoulDay(1))).reason, 'invalid_date', '미래');
  const history = await rows('SELECT assessed_on, severity FROM public.member_condition_progress WHERE condition_id=$1 ORDER BY assessed_on', [c1]);
  assert.deepEqual(history.map((h) => [dayOf(h.assessed_on), h.severity]),
    [['2026-11-05', 'mild'], ['2026-11-10', 'moderate'], [today, 'severe']]);
  assert.equal((await as(trainerB, 'SELECT public.assess_member_condition($1,$2) AS result', [c1, 'mild'])).reason, 'condition_not_found');

  const plan = await seedHomework(db, { trainer: trainerA, member: memberA });
  const targets = (list, actor = trainerA, hw = plan.hw) =>
    as(actor, 'SELECT public.set_plan_targets($1,$2::jsonb) AS result', [hw, JSON.stringify(list)]);
  const t1 = await targets([{ condition_id: c1, goal: 'Synthetic goal' }, { condition_id: c2 }]);
  assert.equal(t1.success, true, JSON.stringify(t1));
  assert.equal(t1.targets.length, 2);
  assert.deepEqual(await targets([{ condition_id: c1, goal: 'Synthetic goal' }, { condition_id: c2 }]), t1, '같은 요청은 같은 결과');
  assert.equal((await targets([{ condition_id: c1 }, { condition_id: c1 }])).reason, 'invalid_targets');
  assert.equal((await targets([{ condition_id: c1 }], trainerB)).reason, 'plan_not_found');

  const care = (id, state, day = null) => as(trainerA, 'SELECT public.set_member_condition_care($1,$2,$3::date) AS result', [id, state, day]);
  assert.equal((await care(c2, 'maintenance')).success, true);
  assert.equal((await care(c2, 'ended', today)).success, true);
  const ended = await one('SELECT care_state, resolved_on FROM public.member_conditions WHERE id=$1', [c2]);
  assert.equal(ended.care_state, 'ended');
  assert.equal(dayOf(ended.resolved_on), today, '기존 앱이 보는 resolved_on 도 맞춰짐');
  assert.equal((await care(c2, 'active')).reason, 'condition_ended');
  assert.equal((await assess(c2, 'mild', today)).reason, 'condition_ended');
  assert.equal((await targets([{ condition_id: c1 }, { condition_id: c2 }])).success, true, '이미 연결된 종료 상태는 유지 가능');
  const plan2 = await seedHomework(db, { trainer: trainerA, member: memberA });
  assert.equal((await targets([{ condition_id: c2 }], trainerA, plan2.hw)).reason, 'condition_ended');
  const planOther = await seedHomework(db, { trainer: trainerA, member: memberA2 });
  assert.equal((await targets([{ condition_id: c1 }], trainerA, planOther.hw)).reason, 'condition_not_found', '다른 회원의 몸 상태');
  await assert.rejects(db.query(`INSERT INTO public.plan_target_conditions(homework_id, condition_id, member_id, trainer_id)
    VALUES ($1, $2, $3, $4)`, [planOther.hw, c1, memberA2, trainerA]), /plan_target_conditions_condition_fk/);

  // 기존 resolve_member_condition 경로도 관리 종료로 맞춰진다
  const c3 = (await upsert('ankle', 'mild', '2026-11-01')).condition.id;
  const res = await as(trainerA, 'SELECT public.resolve_member_condition($1,$2::date,$3) AS result', [c3, today, uuid()]);
  assert.equal(res.success, true, JSON.stringify(res));
  assert.equal((await one('SELECT care_state FROM public.member_conditions WHERE id=$1', [c3])).care_state, 'ended');
});

// ── 8. 동작 공유 · 가져오기 · 포인트 ────────────────────────────────────────
test('sharing, importing and points follow the v7 rules and stay idempotent', async () => {
  const insertOwn = (actor, center, name) => as(actor, `INSERT INTO public.exercise_catalog(name, status, center_id)
    VALUES ($1, 'draft', $2) RETURNING id AS result`, [name, center]);
  const original = await insertOwn(trainerA, center1, 'Synthetic shared move');
  assert.equal((await one('SELECT author_trainer_id FROM public.exercise_catalog WHERE id=$1', [original])).author_trainer_id, trainerA);

  const share = (actor, id) => as(actor, 'SELECT public.share_exercise($1) AS result', [id]);
  const imp = (actor, id) => as(actor, 'SELECT public.import_exercise($1) AS result', [id]);
  const points = async (t) => (await one('SELECT COALESCE(sum(points),0)::int p FROM public.trainer_point_ledger WHERE trainer_id=$1', [t])).p;

  assert.equal((await share(trainerA, original)).reason, 'body_parts_required');
  await as(trainerA, `INSERT INTO public.exercise_body_parts(exercise_id, body_part_id, role) VALUES ($1,'knee','strengthen'), ($1,'hip','mobility')`, [original]);
  assert.equal((await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT count(*)::int n FROM public.exercise_catalog WHERE id=$1', [original])).rows[0].n)), 0, '공유 전에는 안 보임');
  assert.equal((await share(trainerB, original)).reason, 'not_own_exercise');
  assert.equal((await share(trainerA, original)).replayed, false);
  assert.equal((await share(trainerA, original)).replayed, true);
  await assert.rejects(as(trainerA, `UPDATE public.exercise_catalog SET share_state='private', shared_at=NULL WHERE id=$1 RETURNING id AS result`, [original]),
    /exercise_share_rpc_only/, '공유 칸은 RPC 로만');
  assert.equal((await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT count(*)::int n FROM public.exercise_body_parts WHERE exercise_id=$1', [original])).rows[0].n)), 2, '공유 후에는 부위까지 보임');

  assert.equal((await imp(trainerA, original)).reason, 'own_center_exercise');
  const first = await imp(trainerB, original);
  assert.equal(first.success, true, JSON.stringify(first));
  assert.equal(first.alreadyImported, false);
  const retry = await imp(trainerB, original);
  assert.equal(retry.alreadyImported, true);
  assert.equal(retry.copyExerciseId, first.copyExerciseId);
  assert.equal(await points(trainerA), 1, '가져가기 +1, 재시도는 0');

  const copy = await one('SELECT center_id, author_trainer_id, source_exercise_id, share_state FROM public.exercise_catalog WHERE id=$1', [first.copyExerciseId]);
  assert.deepEqual(copy, { center_id: center2, author_trainer_id: trainerB, source_exercise_id: original, share_state: 'private' });
  assert.equal((await one('SELECT count(*)::int n FROM public.exercise_body_parts WHERE exercise_id=$1', [first.copyExerciseId])).n, 2);
  assert.equal((await share(trainerB, first.copyExerciseId)).reason, 'copy_cannot_be_shared');

  // 플랜: 남의 센터 원본은 막히고, 가져온 복사본은 된다 (+2, 한 번만)
  await assert.rejects(seedHomework(db, { trainer: trainerB, member: memberB, exercises: [original] }), /exercise_not_in_center/);
  await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [first.copyExerciseId] });
  await seedHomework(db, { trainer: trainerB, member: memberB, exercises: [first.copyExerciseId] });
  assert.equal(await points(trainerA), 3);
  assert.equal(await points(trainerB), 0);

  // 수업 마무리로 플랜을 만들 때도 남의 센터 원본은 invalid_plan 으로 거절 (예외 대신 사유 코드)
  const lessonB = await seedLesson(db, { trainer: trainerB, member: memberB, startsAt: '2026-11-05T10:00:00+09:00' });
  const closeWith = (exerciseId) => as(trainerB, 'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4::uuid) AS result',
    [lessonB, '[]', JSON.stringify({ why: 'Synthetic', token: `synthetic-close-${uuid()}`, token_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      items: [{ order_index: 1, name: 'Synthetic', cue: '', target_sets: 3, target_reps: '10회', effort_kind: 'reps', reps: 10, exercise_id: exerciseId, frequency_kind: 'daily' }] }), uuid()]);
  assert.deepEqual(await closeWith(original), { success: false, reason: 'invalid_plan' });
  assert.equal((await one('SELECT status FROM public.lessons WHERE id=$1', [lessonB])).status, 'scheduled');
  assert.equal((await closeWith(first.copyExerciseId)).success, true, '가져온 복사본으로는 됨');

  // 같은 센터의 다른 강사도 각자 가져올 수 있고, 공유 취소 뒤에는 새로 못 가져간다
  assert.equal((await imp(trainerC, original)).success, true);
  assert.equal(await points(trainerA), 4);
  assert.equal((await as(trainerA, 'SELECT public.unshare_exercise($1) AS result', [original])).replayed, false);
  const other = await insertOwn(trainerA, center1, 'Synthetic private move');
  assert.equal((await imp(trainerB, other)).reason, 'exercise_not_shared');
  assert.equal((await one('SELECT count(*)::int n FROM public.exercise_catalog WHERE source_exercise_id=$1', [original])).n, 2, '복사본은 남음');

  // 포인트 원장: 내 것만, 순번 빈틈 없음, 같은 근거 중복 없음
  const ledger = await role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT seq, reason, points FROM public.trainer_point_ledger ORDER BY seq')).rows);
  assert.deepEqual(ledger.map((l) => l.seq), [1, 2, 3]);
  assert.deepEqual(ledger.map((l) => l.reason).sort(), ['import_received', 'import_received', 'used_in_plan']);
  assert.equal((await role(db, 'authenticated', trainerB, async () =>
    (await db.query('SELECT count(*)::int n FROM public.trainer_point_ledger')).rows[0].n)), 0);
  assert.equal((await role(db, 'authenticated', trainerA, async () =>
    (await db.query('SELECT points FROM public.trainer_points')).rows[0].points)), 4);
});

// ── 9. 회원(anon)은 새 테이블 · 강사 RPC 에 접근 못 함 ───────────────────────
test('anon has no access to v7 tables or trainer RPCs', async () => {
  for (const table of ['member_body_measurements', 'member_condition_progress', 'plan_target_conditions',
    'workout_reviews', 'exercise_imports', 'trainer_point_ledger', 'trainer_points']) {
    await assert.rejects(role(db, 'anon', null, () => db.query(`SELECT 1 FROM public.${table} LIMIT 1`)), /permission denied/, table);
  }
  for (const call of ['public.share_exercise(gen_random_uuid())', 'public.import_exercise(gen_random_uuid())',
    "public.set_plan_targets(gen_random_uuid(), '[]'::jsonb)", "public.add_member_body_measurement(gen_random_uuid(), current_date, 170, 60)"]) {
    await assert.rejects(role(db, 'anon', null, () => db.query(`SELECT ${call}`)), /permission denied/, call);
  }
});

// ── 10. 롤백: rules.down → expand.down 이면 v7 이전 스키마와 같다 ────────────
async function schemaSnapshot(target) {
  const q = async (sql) => (await target.query(sql)).rows.map((r) => Object.values(r).join(' | '));
  return {
    columns: await q(`SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'public' ORDER BY 1, 2`),
    constraints: await q(`SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2`),
    indexes: await q(`SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1, 2`),
    functions: await q(`SELECT oid::regprocedure::text, md5(pg_get_functiondef(oid)) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace ORDER BY 1`),
    triggers: await q(`SELECT tgrelid::regclass::text, tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2`),
    policies: await q(`SELECT tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname = 'public' ORDER BY 1, 2`),
  };
}

test('rolling back link/alert rules, rules, then expand restores the pre-v7 schema exactly', async () => {
  const base = await createDb({ upTo: BEFORE_V7 });
  const full = await createDb();
  try {
    const expected = await schemaSnapshot(base);
    await full.exec(rollback('20261215020000_data_v7_link_and_alert_rules.down.sql'));
    await full.exec(rollback('20261215010000_data_v7_rules.down.sql'));
    await full.exec(rollback('20261215000000_data_v7_expand.down.sql'));
    const actual = await schemaSnapshot(full);
    for (const key of Object.keys(expected)) assert.deepEqual(actual[key], expected[key], key);
  } finally {
    await base.close();
    await full.close();
  }
});

test('rules rollback refuses to run when v7-only data would be lost', async () => {
  const full = await createDb();
  try {
    await seedUsers(full, trainerA);
    await seedMember(full, { id: memberA, trainer: trainerA });
    await full.query(`INSERT INTO public.lessons(trainer_id, member_id, series_id, starts_at, ends_at, status)
      VALUES ($1, $2, gen_random_uuid(), '2026-11-01T10:00:00+09:00', '2026-11-01T10:50:00+09:00', 'postponed')`, [trainerA, memberA]);
    await assert.rejects(full.exec(rollback('20261215010000_data_v7_rules.down.sql')), /결석·연기 예약/);
    assert.equal((await full.query(`SELECT count(*)::int n FROM pg_proc WHERE proname = 'import_exercise'`)).rows[0].n, 1, '아무것도 안 지워짐');
  } finally {
    await full.close();
  }
});
