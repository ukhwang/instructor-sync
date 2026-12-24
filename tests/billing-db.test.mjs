import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { createDb, migrations, role, seedHomework, seedMember } from './data-v2-fixture.mjs';

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const ADMIN = '00000000-0000-4000-8000-0000000000a9';
const read = (name) => readFileSync(new URL(name, migrations), 'utf8');
let db;
const as = (actor, sql, params = []) => role(db, 'authenticated', actor, async () => (await db.query(sql, params)).rows[0]?.r);
const srv = async (sql, params = []) => (await db.query(sql, params)).rows[0]?.r;
const mine = (actor = A) => as(actor, 'SELECT public.get_my_subscription() AS r');
const request = (actor, plan = 'standard', months = 1) => as(actor, 'SELECT public.request_manual_payment($1,$2) AS r', [plan, months]);
const decide = (actor, id, ok) => as(actor, 'SELECT public.admin_decide_manual_payment($1,$2,NULL) AS r', [id, ok]);
const begin = (t = A, plan = 'standard') => srv('SELECT public.billing_begin_charge($1,$2) AS r', [t, plan]);
const finish = (order, paid, amount = 10000, key = `pk-${order}`) =>
  srv('SELECT public.billing_finish_charge($1,$2,$3,$4,$5) AS r', [order, paid, key, amount, paid ? null : 'REJECT_CARD_PAYMENT']);
const setEnd = (t, expr) => db.query(`UPDATE public.subscriptions SET current_period_end = ${expr} WHERE trainer_id = $1`, [t]);
const daysLeft = async (t = A) => Number((await db.query(
  `SELECT round(extract(epoch FROM current_period_end - now()) / 86400) d FROM public.subscriptions WHERE trainer_id = $1`, [t])).rows[0].d);
const due = async () => (await db.query('SELECT trainer_id FROM public.billing_due(50)')).rows.map((row) => row.trainer_id);

before(async () => { db = await createDb({ upTo: '20261225010000_member_consents.sql' });
  await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,'old@test.local')`, [A]);
  await db.exec(read('20261225020000_billing.sql'));
  await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,'b@test.local'),($2,'admin@test.local')`, [B, ADMIN]);
  await db.query('INSERT INTO public.app_admins(user_id) VALUES ($1)', [ADMIN]);
  // 운영 Supabase 의 기본 테이블 권한과 같게 맞춘다 (행 범위는 RLS 가 정한다).
  await db.exec('GRANT SELECT ON public.homework TO authenticated; GRANT SELECT, INSERT ON public.members TO authenticated');
});
beforeEach(async () => {
  await db.exec(`TRUNCATE public.payments, public.billing_keys; TRUNCATE public.members CASCADE;
    UPDATE public.plans SET price_krw = CASE id WHEN 'standard' THEN 10000 WHEN 'pro' THEN 20000 END, member_limit = CASE id WHEN 'pro' THEN 100 ELSE 30 END;
    UPDATE public.subscriptions SET plan_id='trial', status='trialing', provider=NULL, current_period_end=now()+interval '28 days',
      cancel_at_period_end=false, failed_charges=0, next_charge_at=NULL;`);
});
after(async () => { await db?.close(); });

test('기존 원장과 새 원장 모두 28일 체험으로 시작한다', async () => {
  assert.equal(await daysLeft(A), 28);
  assert.equal(await daysLeft(B), 28);
  assert.equal((await mine()).entitled, true);
});

test('기간이 끝나면 새 회원·새 숙제만 막히고 읽기는 된다', async () => {
  const member = crypto.randomUUID();
  await seedMember(db, { id: member, trainer: A });
  await seedHomework(db, { trainer: A, member });
  await setEnd(A, "now() - interval '1 minute'");
  await assert.rejects(seedMember(db, { id: crypto.randomUUID(), trainer: A }), /subscription_expired/);
  await assert.rejects(seedHomework(db, { trainer: A, member }), /subscription_expired/);
  const seen = await role(db, 'authenticated', A, async () => (await db.query('SELECT count(*)::int n FROM public.homework')).rows[0].n);
  assert.equal(seen, 1);
  await seedMember(db, { id: crypto.randomUUID(), trainer: B }); // 다른 원장은 영향 없음
});

test('회원 수 한도는 화면을 거치지 않아도 지켜진다', async () => {
  await db.query(`UPDATE public.plans SET member_limit = 1 WHERE id = 'trial'`);
  await seedMember(db, { id: crypto.randomUUID(), trainer: A });
  await assert.rejects(role(db, 'authenticated', A, () => db.query(
    `INSERT INTO public.members(trainer_id, name, phone) VALUES ($1,'x','010-0000-0000')`, [A])), /member_limit_reached/);
});

test('원장은 구독·결제를 직접 고칠 수 없고 남의 것은 볼 수 없다', async () => {
  await request(B);
  for (const sql of [`UPDATE public.subscriptions SET current_period_end = now() + interval '9 years'`,
    `UPDATE public.payments SET status = 'paid'`, `INSERT INTO public.app_admins(user_id) VALUES ('${A}')`,
    `UPDATE public.plans SET price_krw = 100`, 'SELECT * FROM public.billing_keys',
    `SELECT public.billing_begin_charge('${A}','standard')`, `SELECT public.billing_finish_charge('x',true,'k',1,NULL)`,
    `SELECT public.apply_paid_period('${A}')`, `SELECT public.billing_mark_refunded('x')`, 'SELECT * FROM public.billing_due(1)']) {
    await assert.rejects(role(db, 'authenticated', A, () => db.query(sql)), /permission denied/, sql);
  }
  const count = await role(db, 'authenticated', A, async () => (await db.query('SELECT count(*)::int n FROM public.payments')).rows[0].n);
  assert.equal(count, 0);
  await assert.rejects(role(db, 'anon', null, () => db.query('SELECT * FROM public.subscriptions')), /permission denied/);
});

test('계좌이체: 신청 → 운영자 확인 → 남은 기간 뒤로 연장, 두 번 눌러도 한 번만', async () => {
  const asked = await request(A, 'pro', 2);
  assert.equal(asked.amount_krw, 40000);
  assert.equal((await request(A, 'standard', 1)).order_id, asked.order_id, '재신청은 같은 신청을 고친다');
  const id = (await db.query('SELECT id FROM public.payments')).rows[0].id;
  assert.equal((await decide(B, id, true)).reason, 'forbidden');
  assert.equal((await as(B, 'SELECT public.admin_list_payments() AS r')).reason, 'forbidden');
  assert.equal((await as(ADMIN, 'SELECT public.admin_list_payments() AS r')).payments.length, 1);
  assert.equal((await decide(ADMIN, id, true)).success, true);
  const left = await daysLeft();
  assert.ok(left >= 56 && left <= 59, String(left));
  assert.equal((await decide(ADMIN, id, true)).reason, 'already_decided');
  assert.equal(await daysLeft(), left);
  assert.equal((await mine()).plan_id, 'standard');
});

test('가격이 정해지지 않은 요금제는 팔지 않는다', async () => {
  await db.exec('UPDATE public.plans SET price_krw = NULL');
  assert.equal((await request(A)).reason, 'plan_unavailable');
  assert.equal((await request(A, 'trial')).reason, 'plan_unavailable');
  await srv(`SELECT public.billing_save_key($1,'bk','카드') AS r`, [A]);
  assert.equal((await begin()).reason, 'plan_unavailable');
});

test('카드: 주문을 다시 시작해도 같은 주문, 확정은 한 번, 금액이 다르면 거절', async () => {
  assert.equal((await begin()).reason, 'card_required');
  await srv(`SELECT public.billing_save_key($1,'bk-1','신한 1234') AS r`, [A]);
  const first = await begin();
  assert.equal((await begin()).order_id, first.order_id);
  assert.equal((await finish(first.order_id, true, 1)).reason, 'amount_mismatch');
  assert.equal((await finish(first.order_id, true)).status, 'paid');
  const left = await daysLeft();
  assert.equal((await finish(first.order_id, true)).replayed, true);
  assert.equal(await daysLeft(), left);
  assert.equal((await begin()).reason, 'already_active');
  const view = await mine();
  assert.equal(view.card_label, '신한 1234');
  assert.equal(JSON.stringify(view).includes('bk-1'), false, '빌링키는 화면에 나가지 않는다');
});

test('첫 결제가 실패해도 체험 기간은 그대로다', async () => {
  await srv(`SELECT public.billing_save_key($1,'bk','카드') AS r`, [A]);
  const order = await begin();
  await finish(order.order_id, false);
  const view = await mine();
  assert.deepEqual([view.status, view.entitled, await daysLeft()], ['trialing', true, 28]);
  assert.notEqual((await begin()).order_id, order.order_id);
});

test('갱신: 때가 된 구독만, 3번 실패하면 멈추고, 해지하면 결제하지 않는다', async () => {
  await srv(`SELECT public.billing_save_key($1,'bk','카드') AS r`, [A]);
  await finish((await begin()).order_id, true);
  assert.deepEqual(await due(), []);
  await setEnd(A, "now() + interval '2 hours'");
  assert.deepEqual(await due(), [A]);
  assert.equal((await as(A, 'SELECT public.set_my_subscription_cancel(true) AS r')).success, true);
  assert.deepEqual(await due(), []);
  await as(A, 'SELECT public.set_my_subscription_cancel(false) AS r');
  for (let i = 1; i <= 3; i += 1) {
    assert.deepEqual(await due(), [A], `시도 ${i}`);
    await finish((await begin()).order_id, false);
    assert.deepEqual(await due(), [], '같은 날 다시 결제하지 않는다');
    await db.exec(`UPDATE public.subscriptions SET next_charge_at = now() - interval '1 minute' WHERE next_charge_at IS NOT NULL`);
  }
  assert.equal((await mine()).status, 'ended');
  assert.deepEqual(await due(), []);
});

test('환불은 늘어난 기간만 되돌리고 한 번만 적용된다', async () => {
  await srv(`SELECT public.billing_save_key($1,'bk','카드') AS r`, [A]);
  const order = await begin();
  assert.equal((await srv('SELECT public.billing_mark_refunded($1) AS r', [order.order_id])).reason, 'not_paid');
  await finish(order.order_id, true);
  await srv('SELECT public.billing_mark_refunded($1) AS r', [order.order_id]);
  assert.equal(await daysLeft(), 28);
  assert.equal((await srv('SELECT public.billing_mark_refunded($1) AS r', [order.order_id])).replayed, true);
  assert.equal(await daysLeft(), 28);
});

test('롤백: 결제 기록이 있으면 멈추고, 없으면 깨끗이 되돌린다', async () => {
  await srv(`SELECT public.billing_save_key($1,'bk','카드') AS r`, [A]);
  await finish((await begin()).order_id, true);
  const down = read('rollback/20261225020000_billing.down.sql');
  await assert.rejects(db.exec(down), /billing_rollback_blocked/);
  await db.exec('ROLLBACK').catch(() => {});
  await db.exec('TRUNCATE public.payments');
  await db.exec(down);
  await seedMember(db, { id: crypto.randomUUID(), trainer: A });
  await db.exec(read('20261225020000_billing.sql'));
  assert.equal(await daysLeft(B), 28);
});
