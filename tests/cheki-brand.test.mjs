import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadModule } from './load-module.mjs';

const { chekiMark, chekiBadge, CHEKI_BRAND, CHEKI_MARK_VIEW, CHEKI_MARK_RADIUS } = loadModule('lib/cheki/brand.ts');
const { PALETTE } = loadModule('lib/cheki/sprite.ts');

const RECT = /M(-?\d+) (-?\d+)h(-?\d+)v(-?\d+)h(-?\d+)z/g;

function rectsOf(badge) {
  const out = [];
  for (const path of badge.paths) {
    for (const match of path.d.matchAll(RECT)) {
      const [, x, y, w, h] = match.map(Number);
      out.push({ x, y, w, h, color: path.color });
    }
  }
  return out;
}

test('A안 로고 원본은 기본 체키 풀바디(22×31)다', () => {
  const mark = chekiMark();
  assert.equal(mark.width, 22);
  assert.equal(mark.height, 31);
  assert.ok(mark.runs.length > 80, `runs ${mark.runs.length}`);

  for (const run of mark.runs) {
    assert.ok(run.x >= 0 && run.y >= 0, `${run.x},${run.y}`);
    assert.ok(run.x + run.width <= mark.width, `가로 넘침 ${run.x}+${run.width}`);
    assert.ok(run.y + run.height <= mark.height, `세로 넘침 ${run.y}`);
  }

  const palette = new Set(Object.values(PALETTE));
  for (const run of mark.runs) assert.ok(palette.has(run.color), run.color);
});

test('뱃지는 도트를 1px(CSS)로 그려 어떤 크기에서도 뭉개지지 않는다', () => {
  const mark = chekiMark();

  for (const size of [36, 44]) {
    const badge = chekiBadge(size);
    assert.equal(badge.size, size);
    assert.equal(badge.radius, Math.round((size * CHEKI_MARK_RADIUS) / CHEKI_MARK_VIEW));
    assert.equal(CHEKI_BRAND.cobalt, '#2563EB');

    const rects = rectsOf(badge);
    // 사각형 수는 원본 run 수와 같다 — 도트 1개 = 1px 이라 뭉개지거나 합쳐지지 않는다
    assert.equal(rects.length, mark.runs.length);
    for (const rect of rects) {
      assert.ok(Number.isInteger(rect.x) && Number.isInteger(rect.y), `소수 좌표 ${rect.x},${rect.y}`);
      assert.ok(rect.x >= 0 && rect.y >= 0, `범위 밖 ${rect.x},${rect.y}`);
      assert.ok(rect.x + rect.w <= size, `가로 넘침 ${rect.x}+${rect.w}`);
      assert.ok(rect.y + rect.h <= size, `세로 넘침 ${rect.y}+${rect.h}`);
    }
  }
});

test('44px 뱃지에서 캐릭터는 위 4 · 좌우 11 여백으로 가운데 선다', () => {
  const rects = rectsOf(chekiBadge(44));
  assert.equal(Math.min(...rects.map((r) => r.x)), 11);
  assert.equal(Math.max(...rects.map((r) => r.x + r.w)), 33);
  assert.equal(Math.min(...rects.map((r) => r.y)), 4);
  assert.equal(Math.max(...rects.map((r) => r.y + r.h)), 35);
});

test('같은 크기는 한 벌만 만들어 돌려준다', () => {
  assert.equal(chekiBadge(36), chekiBadge(36));
  assert.equal(chekiMark(), chekiMark());
});
