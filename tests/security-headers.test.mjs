import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const {
  buildContentSecurityPolicyReportOnly,
  GLOBAL_SECURITY_HEADERS,
  TOKEN_ROUTE_SECURITY_HEADERS,
} = loadModule('lib/security-headers.ts');

function toMap(headers) {
  return new Map(headers.map((entry) => [entry.key, entry.value]));
}

test('전역 보안 헤더에 필수 방어선과 microphone=(self) 정책이 포함된다', () => {
  const headers = toMap(GLOBAL_SECURITY_HEADERS);
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headers.get('X-Frame-Options'), 'DENY');
  assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');

  const permissions = headers.get('Permissions-Policy') ?? '';
  assert.match(permissions, /camera=\(\)/);
  assert.match(permissions, /geolocation=\(\)/);
  assert.match(permissions, /microphone=\(self\)/);

  const csp = headers.get('Content-Security-Policy-Report-Only') ?? '';
  assert.equal(csp, buildContentSecurityPolicyReportOnly());
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /https:\/\/raw\.githubusercontent\.com/);
  assert.match(csp, /https:\/\/\*\.supabase\.co/);
});

test('회원/리포트 토큰 경로는 Referrer-Policy: no-referrer 를 적용한다', () => {
  const headers = toMap(TOKEN_ROUTE_SECURITY_HEADERS);
  assert.equal(headers.get('Referrer-Policy'), 'no-referrer');
});
