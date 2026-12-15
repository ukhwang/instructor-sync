import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const { isCronAuthorized } = loadModule('lib/cron-auth.ts');

test('CRON_SECRET 이 설정되지 않으면 하위 호환을 위해 통과한다', () => {
  assert.equal(isCronAuthorized(null, undefined), true);
  assert.equal(isCronAuthorized(null, ''), true);
  assert.equal(isCronAuthorized('Bearer anything', '   '), true);
});

test('CRON_SECRET 이 설정되면 정확한 Bearer 토큰만 허용한다', () => {
  const secret = 'my-very-secret-cron-token-2026';
  assert.equal(isCronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(isCronAuthorized(null, secret), false);
  assert.equal(isCronAuthorized('', secret), false);
  assert.equal(isCronAuthorized(secret, secret), false);
  assert.equal(isCronAuthorized(`Basic ${secret}`, secret), false);
  assert.equal(isCronAuthorized('Bearer wrong-token', secret), false);
  assert.equal(isCronAuthorized(`Bearer ${secret.slice(0, -1)}X`, secret), false);
});
