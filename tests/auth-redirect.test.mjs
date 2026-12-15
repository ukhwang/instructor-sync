import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const { safeNextPath, resolvePublicOrigin } = loadModule('lib/auth-redirect.ts');

test('safeNextPath 는 정상 내부 경로와 쿼리·해시를 유지한다', () => {
  assert.equal(safeNextPath('/app'), '/app');
  assert.equal(safeNextPath('/app/members/1?tab=summary#top'), '/app/members/1?tab=summary#top');
  assert.equal(safeNextPath('/app/schedules'), '/app/schedules');
});

test('safeNextPath 는 Open Redirect 우회 패턴을 모두 /app 으로 차단한다', () => {
  for (const malicious of [
    null,
    '',
    '//evil.com',
    '/\\evil.com',
    '/\\/evil.com',
    '///evil.com',
    'https://evil.com',
    'http://evil.com/app',
    'javascript:alert(1)',
    '/app\r\nSet-Cookie: a=b',
    '/app\0/test',
  ]) {
    assert.equal(safeNextPath(malicious), '/app', `차단 실패: ${String(malicious)}`);
  }
});

test('resolvePublicOrigin 은 development 에서 requestUrl.origin 을 반환한다', () => {
  const origin = resolvePublicOrigin({
    requestUrl: new URL('http://localhost:3000/auth/callback?code=1'),
    forwardedHost: 'evil.com',
    forwardedProto: 'https',
    nodeEnv: 'development',
    appUrl: 'https://prod.example.com',
  });
  assert.equal(origin, 'http://localhost:3000');
});

test('resolvePublicOrigin 은 production 에서 유효한 NEXT_PUBLIC_APP_URL 을 우선 사용한다', () => {
  const origin = resolvePublicOrigin({
    requestUrl: new URL('https://internal.local/auth/callback'),
    forwardedHost: 'spoofed.evil.com',
    forwardedProto: 'https',
    nodeEnv: 'production',
    appUrl: 'https://instructor-sync-three.vercel.app/some/path',
  });
  assert.equal(origin, 'https://instructor-sync-three.vercel.app');
});

test('resolvePublicOrigin 은 appUrl 이 없을 때 유효한 x-forwarded-host 만 허용한다', () => {
  const valid = resolvePublicOrigin({
    requestUrl: new URL('https://fallback.local/auth/callback'),
    forwardedHost: 'preview-123.vercel.app',
    forwardedProto: 'https',
    nodeEnv: 'production',
  });
  assert.equal(valid, 'https://preview-123.vercel.app');

  const malicious = resolvePublicOrigin({
    requestUrl: new URL('https://fallback.local/auth/callback'),
    forwardedHost: 'evil.com/path?x=1',
    forwardedProto: 'javascript',
    nodeEnv: 'production',
  });
  assert.equal(malicious, 'https://fallback.local');
});
