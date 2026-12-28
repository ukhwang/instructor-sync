import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** 함수 본문(다음 `export async function` 전까지)만 잘라 낸다. */
function body(source, name) {
  const start = source.indexOf(`export async function ${name}(`);
  assert.notEqual(start, -1, `${name} 를 찾을 수 없다`);
  const next = source.indexOf('\nexport async function ', start + 10);
  return source.slice(start, next === -1 ? undefined : next);
}

const homework = read('app/actions/homework.ts');
const loop = read('app/actions/loop.ts');

/**
 * 회원이 토큰으로 건강정보(통증·느낌·메모)를 보내는 Server Action 은 모두
 * 저장 전에 동의를 확인해야 한다. 새 경로를 만들면 이 목록에 추가한다.
 */
const HEALTH_DATA_ACTIONS = [
  ['app/actions/homework.ts', homework, 'submitFeedbackAction'],
  ['app/actions/loop.ts', loop, 'savePrecheckAction'],
  ['app/actions/loop.ts', loop, 'submitSurveyAction'],
];

for (const [file, source, name] of HEALTH_DATA_ACTIONS) {
  test(`${name} 은 저장 전에 건강정보 동의를 확인한다`, () => {
    const fn = body(source, name);
    const guard = fn.indexOf('requireHealthConsent(');
    assert.notEqual(guard, -1, `${file} ${name} 에 requireHealthConsent 가 없다`);
    // 동의 확인은 어떤 저장 호출보다 앞서야 한다.
    for (const write of ['submitWorkoutRpc(', 'submitHomeworkFeedbackV2Server(', 'saveLessonPrecheck(']) {
      const at = fn.indexOf(write);
      if (at !== -1) assert.ok(guard < at, `${name}: ${write} 보다 동의 확인이 먼저여야 한다`);
    }
    assert.match(fn, /if \(!consent\.ok\)/, `${name}: 동의 실패 시 저장 없이 돌아와야 한다`);
  });
}

test('동의 확인은 확인 실패 시 저장하지 않는다 (fail-closed)', () => {
  const guard = read('lib/consent-server.ts');
  assert.match(guard, /consent_required/);
  assert.match(guard, /unavailable/);
  assert.match(guard, /isPublicDemoToken\(token\)\) return \{ ok: true \}/, '데모 토큰만 통과해야 한다');
});

test('회원 토큰으로 건강정보를 보내는 새 Server Action 을 놓치지 않는다', () => {
  // submit/save 로 시작하고 token 을 받는 loop 액션 목록이 위 목록과 같아야 한다.
  const names = [...loop.matchAll(/export async function (save\w+|submit\w+)Action\(/g)].map((m) => `${m[1]}Action`);
  const guarded = new Set(HEALTH_DATA_ACTIONS.map(([, , name]) => name));
  // saveConditionAction 은 원장(로그인) 전용이라 토큰 경로가 아니다.
  const trainerOnly = new Set(['saveConditionAction']);
  for (const name of names) {
    assert.ok(guarded.has(name) || trainerOnly.has(name), `${name}: 동의 확인 대상인지 정해 주세요`);
  }
});
