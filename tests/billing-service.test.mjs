import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const { createTossClient } = loadModule('lib/billing/toss.ts');
const { chargeSubscription, refundPayment, registerCardAndSubscribe, renewDueSubscriptions } = loadModule('lib/billing/service.ts');
const { daysLeft, subscriptionErrorReason } = loadModule('lib/billing/types.ts');

const reply = (status, body) => new Response(JSON.stringify(body), { status });
const DONE = { paymentKey: 'pk', orderId: 'hwt-1', status: 'DONE', totalAmount: 10000 };
const ORDER = { success: true, order_id: 'hwt-1', amount_krw: 10000, resumed: false, plan_name: '유료', customer_key: 'ck', billing_key: 'bk' };

function setup({ responses = [], order = ORDER, due = [], payment = null } = {}) {
  const http = [];
  const rpc = [];
  const fetcher = async (url, init) => {
    http.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const db = {
    rpc: async (name, args) => {
      rpc.push({ name, args });
      if (name === 'billing_begin_charge') return { data: order, error: null };
      if (name === 'billing_finish_charge') return { data: { success: true, status: args.p_paid ? 'paid' : 'failed' }, error: null };
      if (name === 'billing_due') return { data: due, error: null };
      return { data: { success: true }, error: null };
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: payment, error: null }) }) }) }),
  };
  return { db, toss: createTossClient('test_sk', fetcher), http, rpc, called: (name) => rpc.filter((call) => call.name === name) };
}

test('카드 승인: 금액은 DB 주문에서, 시크릿 키는 헤더로, 멱등키는 주문번호로 보낸다', async () => {
  const t = setup({ responses: [reply(200, DONE)] });
  assert.deepEqual(await chargeSubscription(t.db, t.toss, 'A', 'standard'), { ok: true });
  assert.equal(t.http[0].url, 'https://api.tosspayments.com/v1/billing/bk');
  assert.deepEqual(t.http[0].body, { customerKey: 'ck', amount: 10000, orderId: 'hwt-1', orderName: '운동숙제 유료 1개월' });
  assert.equal(t.http[0].init.headers['Idempotency-Key'], 'hwt-1');
  assert.equal(t.http[0].init.headers.Authorization, `Basic ${Buffer.from('test_sk:').toString('base64')}`);
  assert.equal(t.called('billing_finish_charge')[0].args.p_amount, 10000);
});

test('카드 거절은 실패로 기록한다', async () => {
  const t = setup({ responses: [reply(403, { code: 'REJECT_CARD_PAYMENT' })] });
  assert.deepEqual(await chargeSubscription(t.db, t.toss, 'A', 'standard'), { ok: false, reason: 'charge_failed' });
  assert.equal(t.called('billing_finish_charge')[0].args.p_paid, false);
});

test('시간 초과·서버 오류·키 오류는 실패로 세지 않고 처리 중으로 남긴다', async () => {
  for (const response of [new Error('timeout'), reply(500, { code: 'X' }), reply(400, { code: 'INVALID_API_KEY' }), reply(200, { odd: 1 }), reply(200, { ...DONE, status: 'IN_PROGRESS' })]) {
    const t = setup({ responses: [response] });
    assert.deepEqual(await chargeSubscription(t.db, t.toss, 'A', 'standard'), { ok: false, reason: 'charge_unknown' });
    assert.equal(t.called('billing_finish_charge').length, 0);
  }
});

test('결과를 몰랐던 주문은 먼저 조회하고, 이미 결제됐으면 다시 결제하지 않는다', async () => {
  const paid = setup({ order: { ...ORDER, resumed: true }, responses: [reply(200, DONE)] });
  assert.equal((await chargeSubscription(paid.db, paid.toss, 'A', 'standard')).ok, true);
  assert.deepEqual(paid.http.map((call) => [call.init.method, call.url.split('/v1')[1]]), [['GET', '/payments/orders/hwt-1']]);
  const none = setup({ order: { ...ORDER, resumed: true }, responses: [reply(404, { code: 'NOT_FOUND_PAYMENT' }), reply(200, DONE)] });
  assert.equal((await chargeSubscription(none.db, none.toss, 'A', 'standard')).ok, true);
  assert.equal(none.http.length, 2);
  const down = setup({ order: { ...ORDER, resumed: true }, responses: [reply(500, {})] });
  assert.equal((await chargeSubscription(down.db, down.toss, 'A', 'standard')).reason, 'charge_unknown');
  assert.equal(down.http.length, 1);
});

test('카드 등록: 다른 고객의 응답이면 저장하지 않고, 카드번호는 끝 4자리만 남긴다', async () => {
  const input = { trainerId: 'A', customerKey: 'ck', authKey: 'ak', planId: 'standard' };
  const bad = setup({ responses: [reply(200, { billingKey: 'bk', customerKey: 'other' })] });
  assert.equal((await registerCardAndSubscribe(bad.db, bad.toss, input)).reason, 'card_failed');
  assert.equal(bad.rpc.length, 0);
  const good = setup({ responses: [reply(200, { billingKey: 'bk', customerKey: 'ck', cardCompany: '신한', cardNumber: '43301234****1234' }), reply(200, DONE)] });
  assert.equal((await registerCardAndSubscribe(good.db, good.toss, input)).ok, true);
  assert.equal(good.called('billing_save_key')[0].args.p_card_label, '신한 1234');
  const swap = setup({ order: { success: false, reason: 'already_active' }, responses: [reply(200, { billingKey: 'bk2', customerKey: 'ck' })] });
  assert.equal((await registerCardAndSubscribe(swap.db, swap.toss, input)).ok, true, '이용 중이면 카드만 바꾼다');
  assert.equal(swap.http.length, 1);
});

test('갱신은 때가 된 구독을 하나씩 처리하고 결과를 센다', async () => {
  const t = setup({ due: [{ trainer_id: 'A', plan_id: 'standard' }, { trainer_id: 'B', plan_id: 'pro' }, { trainer_id: 'C', plan_id: 'pro' }],
    responses: [reply(200, DONE), reply(403, { code: 'EXCEED_MAX_AMOUNT' }), new Error('net')] });
  assert.deepEqual(await renewDueSubscriptions(t.db, t.toss), { due: 3, paid: 1, failed: 1, pending: 1 });
});

test('환불: 토스 취소가 성공해야 기록하고, 계좌이체는 기록만 한다', async () => {
  const card = { provider: 'toss', payment_key: 'pk', status: 'paid' };
  const ok = setup({ payment: card, responses: [reply(200, { ...DONE, status: 'CANCELED' })] });
  assert.equal((await refundPayment(ok.db, ok.toss, 'hwt-1')).ok, true);
  const fail = setup({ payment: card, responses: [reply(400, { code: 'NOT_CANCELABLE_PAYMENT' })] });
  assert.equal((await refundPayment(fail.db, fail.toss, 'hwt-1')).ok, false);
  assert.equal(fail.called('billing_mark_refunded').length, 0);
  const manual = setup({ payment: { provider: 'manual', payment_key: null, status: 'paid' } });
  assert.equal((await refundPayment(manual.db, null, 'hwm-1')).ok, true);
  assert.equal(manual.http.length, 0);
});

test('화면 계산: 남은 날과 DB 오류 구분', () => {
  assert.equal(daysLeft('2026-12-26T00:00:00Z', Date.parse('2026-12-25T01:00:00Z')), 1);
  assert.equal(daysLeft('2026-12-24T00:00:00Z', Date.parse('2026-12-25T00:00:00Z')), 0);
  assert.equal(subscriptionErrorReason({ message: 'subscription_expired' }), 'subscription_expired');
  assert.equal(subscriptionErrorReason(null), null);
});
