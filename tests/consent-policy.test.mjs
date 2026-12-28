import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const policy = loadModule('lib/consent/policy.ts');
const schemas = loadModule('lib/consent-schemas.ts');

test('동의서에 법정 고지 항목(수집 항목·목적·보관·거부 권리·철회)이 모두 있다', () => {
  const headings = policy.CONSENT_ITEMS.map((i) => i.heading).join('|');
  for (const key of ['무엇을 모으나요', '어디에 쓰나요', '얼마나 보관하나요', '동의하지 않으면요', '철회']) {
    assert.match(headings, new RegExp(key));
  }
  for (const item of policy.CONSENT_ITEMS) assert.ok(item.body.length > 20, item.heading);
});

test('수집 항목 문구가 실제 수집하는 데이터와 맞는다 (느낌·부위·점수·메모, 녹음 미저장)', () => {
  const collected = policy.CONSENT_ITEMS.find((i) => i.heading.includes('무엇을'))?.body ?? '';
  for (const word of ['느낌', '부위', '0~10', '메모', '녹음은 저장하지 않습니다']) assert.ok(collected.includes(word), word);
});

test('버전은 비어 있지 않고 64자 이하 (DB 제약과 동일)', () => {
  assert.ok(policy.CONSENT_POLICY_VERSION.length >= 1 && policy.CONSENT_POLICY_VERSION.length <= 64);
});

test('초안 여부가 명시돼 있다 (법률 검토 전 배포 방지 표식)', () => {
  assert.equal(typeof policy.POLICY_IS_DRAFT, 'boolean');
});

test('입력 스키마: 토큰 필수, agreed 는 boolean 만', () => {
  const ok = schemas.setConsentInputSchema.safeParse({ token: 't', agreed: true });
  assert.equal(ok.success, true);
  assert.equal(schemas.setConsentInputSchema.safeParse({ token: '', agreed: true }).success, false);
  assert.equal(schemas.setConsentInputSchema.safeParse({ token: 't', agreed: 'yes' }).success, false);
  assert.equal(schemas.setConsentInputSchema.safeParse({ token: 't' }).success, false);
});

test('RPC 응답 스키마: 성공/실패 두 형태만 통과', () => {
  assert.equal(schemas.consentRpcSchema.safeParse({ success: true, agreed: false }).success, true);
  assert.equal(schemas.consentRpcSchema.safeParse({ success: false, reason: 'expired' }).success, true);
  assert.equal(schemas.consentRpcSchema.safeParse({ success: true }).success, false);
  assert.equal(schemas.consentRpcSchema.safeParse(null).success, false);
});
