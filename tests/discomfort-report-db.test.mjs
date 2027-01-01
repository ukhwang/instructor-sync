import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import {
  createDb,
  migrations,
  role,
  seedExercise,
  seedHomework,
  seedMember,
  seedUsers,
} from './data-v2-fixture.mjs';
import { loadModule } from './load-module.mjs';

const { LEGAL_VERSION } = loadModule('lib/legal.ts');
const readSql = (name) => readFileSync(new URL(name, migrations), 'utf8');
const upSql = readSql('20261230000000_discomfort_report.sql');
const downSql = readSql('rollback/20261230000000_discomfort_report.down.sql');

const trainerA = '00000000-0000-4000-8000-0000000000a1';
const trainerB = '00000000-0000-4000-8000-0000000000b1';
const memberA = '00000000-0000-4000-8000-0000000001a1';
const memberB = '00000000-0000-4000-8000-0000000001b1';

const kstDay = (offsetDays = 0) =>
  new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86_400_000).toISOString().slice(0, 10);

const legacyFunctions = [
  'open_homework',
  'open_homework_checked',
  'submit_homework_feedback',
  'submit_homework_feedback_v2',
  'create_homework',
  'create_homework_v2',
  'report_homework_event',
  'complete_lesson',
  'log_homework',
];

let db;
let ex1;
let ex2;
let planA;
let planB;
let passA;
let tablesBefore;
let legacyDefsBefore;

const uuid = () => crypto.randomUUID();
const anon = (sql, params = []) =>
  role(db, 'anon', null, async () => (await db.query(sql, params)).rows[0].r);

const listPublicTables = async () =>
  (
    await db.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`,
    )
  ).rows.map((row) => row.table_name);

const getLegacyDefs = async () =>
  (
    await db.query(
      `SELECT oid::regprocedure::text AS signature, pg_get_functiondef(oid) AS definition
       FROM pg_proc WHERE proname = ANY($1::text[]) ORDER BY oid`,
      [legacyFunctions],
    )
  ).rows;

async function issuePassAndConsent(token, last4) {
  const verified = await anon('SELECT public.verify_homework_member_phone($1,$2) AS r', [token, last4]);
  assert.equal(verified.success, true, JSON.stringify(verified));
  const consented = await anon('SELECT public.record_member_consent($1,$2,$3,true,true) AS r', [
    token,
    verified.pass,
    LEGAL_VERSION,
  ]);
  assert.equal(consented.success, true, JSON.stringify(consented));
  return verified.pass;
}

before(async () => {
  db = await createDb({ upTo: '20261225020000_billing.sql' });
  tablesBefore = await listPublicTables();
  legacyDefsBefore = await getLegacyDefs();

  await db.exec(upSql);

  await seedUsers(db, trainerA, trainerB);
  await seedMember(db, { id: memberA, trainer: trainerA, name: '합성회원A', phone: '010-1111-2222' });
  await seedMember(db, { id: memberB, trainer: trainerB, name: '합성회원B', phone: '010-3333-4444' });
  ex1 = await seedExercise(db, { name: 'Synthetic glute bridge' });
  ex2 = await seedExercise(db, { name: 'Synthetic bird dog' });
});

beforeEach(async () => {
  await db.exec(`
    TRUNCATE public.risk_alerts, public.workout_items, public.workouts,
      public.workout_requests, public.homework_member_event_requests,
      public.homework_submission_requests, public.homework_submissions,
      public.homework_item_results, public.homework_logs, public.homework_items,
      public.homework, public.member_consents, public.member_conditions CASCADE;
  `);
  planA = await seedHomework(db, {
    trainer: trainerA,
    member: memberA,
    exercises: [ex1, ex2],
    createdDaysAgo: 5,
  });
  planB = await seedHomework(db, {
    trainer: trainerB,
    member: memberB,
    exercises: [ex1],
    createdDaysAgo: 5,
  });
  passA = await issuePassAndConsent(planA.token, '2222');
});

after(async () => {
  await db?.close();
});

test('신규 테이블 0개, 기존 레거시 RPC 정의 불변, body_parts 최소 자식·기타·model_region 시드 확인', async () => {
  assert.deepEqual(await listPublicTables(), tablesBefore, '신규 테이블을 한 개도 추가하지 않는다');
  assert.deepEqual(await getLegacyDefs(), legacyDefsBefore, '기존 레거시 RPC 본문·시그니처 불변');

  const parts = (
    await db.query('SELECT id, parent_id, name, model_region FROM public.body_parts ORDER BY sort_order, id')
  ).rows;
  assert.equal(parts.length, 18);
  const byId = Object.fromEntries(parts.map((row) => [row.id, row]));

  for (const originalId of [
    'upper', 'lower', 'trunk', 'neck', 'shoulder', 'elbow', 'wrist',
    'upper_back', 'lower_back', 'hip', 'knee', 'ankle', 'foot',
  ]) {
    assert.ok(byId[originalId], `기존 body_part 보존: ${originalId}`);
  }
  assert.equal(byId.lower_back.model_region, 'back_lumbar_pelvis');
  assert.equal(byId.hip.model_region, 'back_lumbar_pelvis');
  assert.equal(byId.si_joint.parent_id, 'hip');
  assert.equal(byId.glute.parent_id, 'hip');
  assert.equal(byId.neck.model_region, 'back_neck_shoulder');
  assert.equal(byId.shoulder.model_region, 'back_neck_shoulder');
  assert.equal(byId.trapezius.parent_id, 'neck');
  assert.equal(byId.scapula.parent_id, 'upper_back');
  assert.deepEqual(byId.other, {
    id: 'other',
    parent_id: null,
    name: '기타',
    model_region: 'other',
  });
});

test('소유권·최소 권한: 내부 함수 직접 호출 차단, 확인증·동의 필수, 타 원장 격리, member_conditions 자동 쓰기 0건', async () => {
  const report = {
    version: 1,
    entries: [
      {
        view: 'back_lumbar_pelvis',
        zone_id: 'lumbar_right',
        body_part_id: 'lower_back',
        side: 'R',
        symptom: 'sharp',
      },
    ],
  };

  // 내부 함수는 anon/authenticated 모두 직접 실행 불가
  for (const who of ['anon', 'authenticated']) {
    await assert.rejects(
      role(db, who, trainerA, () =>
        db.query('SELECT public.report_homework_discomfort($1,$2,$3::jsonb,NULL,gen_random_uuid())', [
          planA.token,
          passA,
          JSON.stringify(report),
        ]),
      ),
      /permission denied/,
    );
    await assert.rejects(
      role(db, who, trainerA, () =>
        db.query('SELECT public.submit_workout_discomfort($1,$2::date,$3::jsonb,$4::jsonb,NULL,NULL,gen_random_uuid())', [
          planA.token,
          kstDay(0),
          JSON.stringify([{ exercise_id: ex1, completed: true }]),
          JSON.stringify(report),
        ]),
      ),
      /permission denied/,
    );
  }

  // 확인증 누락 → phone_check_required
  const noPass = await anon(
    'SELECT public.report_homework_discomfort_checked($1,NULL,$2::jsonb,NULL,gen_random_uuid()) AS r',
    [planA.token, JSON.stringify(report)],
  );
  assert.deepEqual(noPass, { success: false, reason: 'phone_check_required' });

  // 동의 전 회원(planB) → consent_required
  const verifiedB = await anon('SELECT public.verify_homework_member_phone($1,$2) AS r', [planB.token, '4444']);
  const noConsent = await anon(
    'SELECT public.report_homework_discomfort_checked($1,$2,$3::jsonb,NULL,gen_random_uuid()) AS r',
    [planB.token, verifiedB.pass, JSON.stringify(report)],
  );
  assert.deepEqual(noConsent, { success: false, reason: 'consent_required' });

  // 다른 숙제의 homework_item_id 참조 시도 → invalid_homework_item
  const crossItem = await anon(
    'SELECT public.report_homework_discomfort_checked($1,$2,$3::jsonb,NULL,gen_random_uuid()) AS r',
    [
      planA.token,
      passA,
      JSON.stringify({
        version: 1,
        entries: [{ ...report.entries[0], homework_item_id: planB.items[0] }],
      }),
    ],
  );
  assert.deepEqual(crossItem, { success: false, reason: 'invalid_homework_item' });

  // 정상 제출 후 원장 A만 조회되고 원장 B에게는 0건, 응답에 원문 토큰·전화번호 미포함, member_conditions 0건
  const ok = await anon(
    'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,$7,gen_random_uuid()) AS r',
    [
      planA.token,
      passA,
      kstDay(0),
      JSON.stringify([{ exercise_id: ex1, completed: true }]),
      JSON.stringify(report),
      'uneasy',
      '오른쪽 허리가 시큰해요',
    ],
  );
  assert.equal(ok.success, true);
  assert.equal(JSON.stringify(ok).includes(planA.token), false, '응답에 원문 토큰 금지');
  assert.equal(JSON.stringify(ok).includes('010-'), false, '응답에 연락처 금지');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.member_conditions')).rows[0].n, 0);

  const seenByA = await role(db, 'authenticated', trainerA, async () => ({
    workouts: (await db.query('SELECT id FROM public.workouts')).rows.length,
    alerts: (await db.query('SELECT reason FROM public.risk_alerts')).rows.map((r) => r.reason),
  }));
  const seenByB = await role(db, 'authenticated', trainerB, async () => ({
    workouts: (await db.query('SELECT id FROM public.workouts')).rows.length,
    alerts: (await db.query('SELECT reason FROM public.risk_alerts')).rows.length,
  }));
  assert.deepEqual(seenByA, { workouts: 1, alerts: ['sharp_discomfort'] });
  assert.deepEqual(seenByB, { workouts: 0, alerts: 0 });
});

test('복수 증상(tight + tingle 동시) + 기타(other) 저장 시 최고 심각도 1건 미러링 및 멱등성·충돌 검증', async () => {
  const reqId = uuid();
  const entries = [
    {
      view: 'back_lumbar_pelvis',
      zone_id: 'lumbar_left',
      body_part_id: 'lower_back',
      side: 'L',
      symptom: 'tight',
      homework_item_id: planA.items[0],
    },
    {
      view: 'back_lumbar_pelvis',
      zone_id: 'glute_right',
      body_part_id: 'glute',
      side: 'R',
      symptom: 'tingle',
      homework_item_id: planA.items[0],
    },
    {
      view: 'other',
      zone_id: 'other',
      body_part_id: 'other',
      side: null,
      symptom: 'sharp',
      custom_area: '  발목 바깥쪽  ',
      homework_item_id: planA.items[1],
    },
  ];

  const first = await anon(
    'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,$7,$8::uuid) AS r',
    [
      planA.token,
      passA,
      kstDay(0),
      JSON.stringify([
        { exercise_id: ex1, completed: true },
        { exercise_id: ex2, completed: false },
      ]),
      JSON.stringify({ version: 1, entries }),
      'hurt',
      '둔근 쪽이 찌릿해서 멈췄어요',
      reqId,
    ],
  );
  assert.equal(first.success, true);

  // workout 전체에 3개 구역 모두 보존, 유발 동작명 자동 채움, custom_area trim
  const workoutRow = (await db.query('SELECT discomfort_entries FROM public.workouts')).rows[0];
  assert.equal(workoutRow.discomfort_entries.entries.length, 3);
  const otherEntry = workoutRow.discomfort_entries.entries.find((e) => e.view === 'other');
  assert.equal(otherEntry.custom_area, '발목 바깥쪽');
  assert.equal(otherEntry.exercise_name, 'Synthetic 2');

  // ex1 에는 tight(3) + tingle(8) 이 귀속되어 최고 심각도 tingle(glute, R, 8, numbness=true)이 스칼라 미러링됨
  const itemRows = (
    await db.query(
      `SELECT exercise_id, pain_body_part_id, pain_side, pain_score, numbness, discomfort_entries
       FROM public.workout_items ORDER BY exercise_id`,
    )
  ).rows;
  const itemEx1 = itemRows.find((r) => r.exercise_id === ex1);
  const itemEx2 = itemRows.find((r) => r.exercise_id === ex2);
  assert.equal(itemEx1.pain_body_part_id, 'glute');
  assert.equal(itemEx1.pain_side, 'R');
  assert.equal(itemEx1.pain_score, 8);
  assert.equal(itemEx1.numbness, true);
  assert.equal(itemEx1.discomfort_entries.entries.length, 2);

  // ex2 에는 기타(other, sharp=6) 미러링
  assert.equal(itemEx2.pain_body_part_id, 'other');
  assert.equal(itemEx2.pain_side, null);
  assert.equal(itemEx2.pain_score, 6);
  assert.equal(itemEx2.numbness, false);

  // 알림: ex1 → numbness(빨강), ex2 → sharp_discomfort(노랑); mapped 점수 8로 pain_high 중복 발동 안 함
  const alertReasons = (await db.query('SELECT reason FROM public.risk_alerts ORDER BY reason')).rows.map(
    (r) => r.reason,
  );
  assert.deepEqual(alertReasons, ['numbness', 'sharp_discomfort']);

  // 멱등성: 배열 순서를 뒤집어 같은 request_id 로 재시도해도 동일 응답 & 행 증가 0
  const replay = await anon(
    'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,$7,$8::uuid) AS r',
    [
      planA.token,
      passA,
      kstDay(0),
      JSON.stringify([
        { exercise_id: ex2, completed: false },
        { exercise_id: ex1, completed: true },
      ]),
      JSON.stringify({ version: 1, entries: [...entries].reverse() }),
      'hurt',
      '둔근 쪽이 찌릿해서 멈췄어요',
      reqId,
    ],
  );
  assert.deepEqual(replay, first);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.workouts')).rows[0].n, 1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.risk_alerts')).rows[0].n, 2);

  // 같은 request_id 에 다른 증상을 보내면 request_payload_conflict
  const conflict = await anon(
    'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,$7,$8::uuid) AS r',
    [
      planA.token,
      passA,
      kstDay(0),
      JSON.stringify([
        { exercise_id: ex1, completed: true },
        { exercise_id: ex2, completed: false },
      ]),
      JSON.stringify({ version: 1, entries: [entries[0]] }),
      'hurt',
      '둔근 쪽이 찌릿해서 멈췄어요',
      reqId,
    ],
  );
  assert.deepEqual(conflict, { success: false, reason: 'request_payload_conflict' });
});

test('pain_jump 오발동 방지: mapped(tight 3 → sharp 6)는 미발동, mapped(sharp → tingle)와 user(+3)는 발동', async () => {
  const submitOn = (day, entry) =>
    anon(
      'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,NULL,gen_random_uuid()) AS r',
      [
        planA.token,
        passA,
        day,
        JSON.stringify([{ exercise_id: ex1, completed: true }]),
        JSON.stringify({ version: 1, entries: [entry] }),
        'uneasy',
      ],
    );

  // Day -3: tight (mapped=3) → 일반 로그, 알림 0건
  const d1 = await submitOn(kstDay(-3), {
    view: 'back_lumbar_pelvis',
    zone_id: 'lumbar_center',
    body_part_id: 'lower_back',
    side: 'B',
    symptom: 'tight',
    score_source: 'mapped',
  });
  assert.equal(d1.success, true);
  assert.deepEqual(d1.alerts, []);

  // Day -2: sharp (mapped=6) → +3이지만 mapped tight→sharp 이므로 pain_jump 미발동, sharp_discomfort 만 발동
  const d2 = await submitOn(kstDay(-2), {
    view: 'back_lumbar_pelvis',
    zone_id: 'lumbar_center',
    body_part_id: 'lower_back',
    side: 'B',
    symptom: 'sharp',
    score_source: 'mapped',
  });
  assert.equal(d2.success, true);
  assert.deepEqual(
    d2.alerts.map((a) => a.reason),
    ['sharp_discomfort'],
  );

  // Day -1: tingle (mapped=8) → 직전 sharp 에서 tingle 로 악화되었으므로 numbness + pain_jump 발동
  const d3 = await submitOn(kstDay(-1), {
    view: 'back_lumbar_pelvis',
    zone_id: 'lumbar_center',
    body_part_id: 'lower_back',
    side: 'B',
    symptom: 'tingle',
    score_source: 'mapped',
  });
  assert.equal(d3.success, true);
  assert.deepEqual(
    d3.alerts.map((a) => a.reason).sort(),
    ['numbness', 'pain_jump'],
  );

  // 별도 부위(neck): Day -1 user score 3 → Day 0 user score 6 (+3) → user 점수이므로 pain_jump 발동
  await submitOn(kstDay(-1), {
    view: 'back_neck_shoulder',
    zone_id: 'neck_center',
    body_part_id: 'neck',
    side: 'B',
    symptom: 'tight',
    score_source: 'user',
    pain_score: 3,
  });
  const d4 = await submitOn(kstDay(0), {
    view: 'back_neck_shoulder',
    zone_id: 'neck_center',
    body_part_id: 'neck',
    side: 'B',
    symptom: 'tight',
    score_source: 'user',
    pain_score: 6,
  });
  assert.equal(d4.success, true);
  assert.deepEqual(
    d4.alerts.map((a) => a.reason),
    ['pain_jump'],
  );
});

test('운동 중 즉시 중단(최종 제출 미도달) 및 exercise_id=NULL 숙제에서도 100% 보존 + 위험 알림 누락 방지 + 원자성', async () => {
  // 1) 매핑된 숙제에서 운동 중 찌릿·저림 보고 후 즉시 중단(최종 설문 미제출)
  const liveReq = uuid();
  const liveStop = await anon(
    'SELECT public.report_homework_discomfort_checked($1,$2,$3::jsonb,$4,$5::uuid) AS r',
    [
      planA.token,
      passA,
      JSON.stringify({
        version: 1,
        entries: [
          {
            view: 'back_neck_shoulder',
            zone_id: 'scapula_medial_left',
            body_part_id: 'scapula',
            side: 'L',
            symptom: 'tingle',
            homework_item_id: planA.items[1],
          },
        ],
      }),
      '날개뼈 안쪽이 찌릿해서 바로 멈췄어요',
      liveReq,
    ],
  );
  assert.equal(liveStop.success, true);
  assert.equal(liveStop.saved_to_workouts, true);
  assert.deepEqual(
    liveStop.alerts.map((a) => a.reason),
    ['numbness'],
  );

  // 최종 제출 없이도 homework_logs + workouts + workout_items(completed=false) + risk_alerts 모두 기록됨
  const liveLog = (await db.query('SELECT payload FROM public.homework_logs WHERE id = $1', [liveStop.log_id])).rows[0];
  assert.equal(liveLog.payload.source, 'live');
  assert.equal(liveLog.payload.discomfort_report.entries[0].zone_id, 'scapula_medial_left');
  assert.equal(liveLog.payload.discomfort_report.entries[0].exercise_name, 'Synthetic 2');
  const liveItem = (await db.query('SELECT completed, pain_body_part_id, numbness FROM public.workout_items')).rows[0];
  assert.deepEqual(liveItem, { completed: false, pain_body_part_id: 'scapula', numbness: true });
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.risk_alerts')).rows[0].n, 1);

  // 2) exercise_id IS NULL 인 레거시 출제 숙제(QuickAssignDrawer 경로)
  const unmappedPlan = await seedHomework(db, {
    trainer: trainerA,
    member: memberA,
    exercises: [null, null],
    createdDaysAgo: 2,
  });
  const unmappedPass = await issuePassAndConsent(unmappedPlan.token, '2222');

  // 원자성 검사: 기타(other) 선택인데 custom_area 가 비어 있으면 제출 전체 롤백 (submissions/logs 0건)
  const invalidOther = await anon(
    'SELECT public.submit_homework_feedback_discomfort_checked($1,$2,$3::uuid[],6,$4,$5::jsonb,gen_random_uuid()) AS r',
    [
      unmappedPlan.token,
      unmappedPass,
      [unmappedPlan.items[0]],
      '메모',
      JSON.stringify({
        version: 1,
        entries: [{ view: 'other', zone_id: 'other', body_part_id: 'other', symptom: 'sharp', custom_area: '   ' }],
      }),
    ],
  );
  assert.deepEqual(invalidOther, { success: false, reason: 'invalid_custom_area' });
  assert.equal(
    (await db.query('SELECT count(*)::int AS n FROM public.homework_submissions WHERE homework_id = $1', [unmappedPlan.hw]))
      .rows[0].n,
    0,
  );

  // exercise_id=NULL 숙제 운동 중 중단 → homework_logs.payload.discomfort_report 보존 + alerts 응답 반환
  const unmappedLive = await anon(
    'SELECT public.report_homework_discomfort_checked($1,$2,$3::jsonb,$4,gen_random_uuid()) AS r',
    [
      unmappedPlan.token,
      unmappedPass,
      JSON.stringify({
        version: 1,
        entries: [
          {
            view: 'back_lumbar_pelvis',
            zone_id: 'sacroiliac_right',
            body_part_id: 'si_joint',
            side: 'R',
            symptom: 'sharp',
            homework_item_id: unmappedPlan.items[0],
          },
        ],
      }),
      '골반 위쪽이 걸려요',
    ],
  );
  assert.equal(unmappedLive.success, true);
  assert.equal(unmappedLive.saved_to_workouts, false);
  assert.deepEqual(
    unmappedLive.alerts.map((a) => a.reason),
    ['sharp_discomfort'],
  );

  // exercise_id=NULL 숙제 최종 제출 → homework_logs.payload.discomfort_report + risk_reasons 원자 결합 + 멱등 재시도
  const finalReq = uuid();
  const finalPayload = {
    version: 1,
    entries: [
      {
        view: 'back_lumbar_pelvis',
        zone_id: 'sacroiliac_right',
        body_part_id: 'si_joint',
        side: 'R',
        symptom: 'tingle',
        homework_item_id: unmappedPlan.items[0],
      },
    ],
  };
  const unmappedFinal = await anon(
    'SELECT public.submit_homework_feedback_discomfort_checked($1,$2,$3::uuid[],8,$4,$5::jsonb,$6::uuid) AS r',
    [
      unmappedPlan.token,
      unmappedPass,
      [unmappedPlan.items[0]],
      '기분: 아픔 | 부위: 골반 위(천장) | 통증: 8/10 | 세트: 3/6',
      JSON.stringify(finalPayload),
      finalReq,
    ],
  );
  assert.equal(unmappedFinal.success, true);
  assert.deepEqual(
    unmappedFinal.alerts.map((a) => a.reason),
    ['numbness'],
  );

  const painLog = (
    await db.query('SELECT payload FROM public.homework_logs WHERE id = $1', [unmappedFinal.pain_log_id])
  ).rows[0];
  assert.equal(painLog.payload.discomfort_report.entries[0].symptom, 'tingle');
  assert.deepEqual(painLog.payload.risk_reasons, ['numbness']);

  const unmappedReplay = await anon(
    'SELECT public.submit_homework_feedback_discomfort_checked($1,$2,$3::uuid[],8,$4,$5::jsonb,$6::uuid) AS r',
    [
      unmappedPlan.token,
      unmappedPass,
      [unmappedPlan.items[0]],
      '기분: 아픔 | 부위: 골반 위(천장) | 통증: 8/10 | 세트: 3/6',
      JSON.stringify(finalPayload),
      finalReq,
    ],
  );
  assert.deepEqual(unmappedReplay, unmappedFinal);
});

test('.down.sql 롤백 시 참조 중인 신규 부위·알림까지 안전하게 복원되고 재적용도 멱등 동작한다', async () => {
  // glute, other, sharp_discomfort 데이터를 실제로 넣은 상태에서 롤백 시험
  await anon(
    'SELECT public.submit_workout_discomfort_checked($1,$2,$3::date,$4::jsonb,$5::jsonb,$6,NULL,gen_random_uuid()) AS r',
    [
      planA.token,
      passA,
      kstDay(0),
      JSON.stringify([
        { exercise_id: ex1, completed: true },
        { exercise_id: ex2, completed: true },
      ]),
      JSON.stringify({
        version: 1,
        entries: [
          {
            view: 'back_lumbar_pelvis',
            zone_id: 'glute_left',
            body_part_id: 'glute',
            side: 'L',
            symptom: 'sharp',
            homework_item_id: planA.items[0],
          },
          {
            view: 'other',
            zone_id: 'other',
            body_part_id: 'other',
            symptom: 'tight',
            custom_area: '종아리',
            homework_item_id: planA.items[1],
          },
        ],
      }),
      'uneasy',
    ],
  );

  await db.exec(downSql);

  // 컬럼·신규 시드·신규 함수가 깨끗이 제거되고 기존 13개 body_parts 와 레거시 RPC 불변
  const cols = (
    await db.query(
      `SELECT count(*)::int AS n FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'discomfort_entries'`,
    )
  ).rows[0].n;
  assert.equal(cols, 0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.body_parts')).rows[0].n, 13);
  assert.deepEqual(await getLegacyDefs(), legacyDefsBefore);

  // 기존 submit_workout_checked 정상 동작 확인
  const legacySubmit = await anon(
    'SELECT public.submit_workout_checked($1,$2,$3::date,$4::jsonb,$5,NULL,gen_random_uuid()) AS r',
    [planA.token, passA, kstDay(-1), JSON.stringify([{ exercise_id: ex1, completed: true }]), 'good'],
  );
  assert.equal(legacySubmit.success, true);

  // 재적용(2회 연속 실행 포함) 멱등 확인
  await db.exec(upSql);
  await db.exec(upSql);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.body_parts')).rows[0].n, 18);
});
