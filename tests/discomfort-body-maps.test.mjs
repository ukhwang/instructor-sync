import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const maps = loadModule('lib/discomfort/body-maps.ts');

test('2개 후면 뷰 각 7구역(총 14구역)이 모두 44x44px 이상 터치 크기를 보장하고 body_parts 코드와 매핑된다', () => {
  const validBodyParts = new Set([
    'lower_back', 'si_joint', 'glute', 'neck', 'trapezius', 'shoulder', 'scapula', 'other',
  ]);
  for (const viewId of maps.ANATOMICAL_VIEWS) {
    const view = maps.BODY_MAP_VIEWS[viewId];
    assert.equal(view.zones.length, 7, `${viewId} 는 정확히 7구역`);
    for (const zone of view.zones) {
      assert.ok(validBodyParts.has(zone.bodyPartId), `${zone.id} -> ${zone.bodyPartId}`);
      assert.ok(['L', 'R', 'B'].includes(zone.side));
      // 300px 모바일 폭(0.9배 축소 270px 기준에서도 >= 44px)을 만족하려면 viewBox 내 최소 49×49 이상
      assert.ok(zone.hitBounds.width >= 52, `${zone.id} width=${zone.hitBounds.width}`);
      assert.ok(zone.hitBounds.height >= 60, `${zone.id} height=${zone.hitBounds.height}`);
      assert.ok(zone.path.startsWith('M '), `${zone.id} SVG path`);
    }
  }
});

test('단일 파서 parseDiscomfortReport 는 직접 객체와 homework_logs.payload 래퍼를 모두 동일하게 파싱한다', () => {
  const raw = {
    version: 1,
    entries: [
      {
        view: 'back_lumbar_pelvis',
        zone_id: 'lumbar_right',
        body_part_id: 'lower_back',
        side: 'R',
        symptom: 'sharp',
        exercise_name: '글루트 브릿지 (Glute Bridge)',
        source: 'live',
      },
      {
        view: 'other',
        zone_id: 'other',
        body_part_id: 'other',
        symptom: 'tingle',
        custom_area: '  발목 바깥쪽  ',
        source: 'survey',
      },
    ],
  };

  const direct = maps.parseDiscomfortReport(raw);
  const wrapped = maps.parseDiscomfortReport({ source: 'live', pain_level: 8, discomfort_report: raw });
  assert.ok(direct);
  assert.deepEqual(direct, wrapped);
  assert.equal(direct.entries[0].pain_score, 6);
  assert.equal(direct.entries[0].score_source, 'mapped');
  assert.equal(direct.entries[1].pain_score, 8);
  assert.equal(direct.entries[1].custom_area, '발목 바깥쪽');

  // 기타(other)에서 custom_area 가 비어 있으면 거절
  assert.equal(
    maps.parseDiscomfortReport({
      version: 1,
      entries: [{ view: 'other', zone_id: 'other', body_part_id: 'other', symptom: 'tight', custom_area: '  ' }],
    }),
    null,
  );
  assert.equal(maps.parseDiscomfortReport(null), null);
  assert.equal(maps.parseDiscomfortReport({ version: 2, entries: [] }), null);
});

test('최고 심각도 롤업(tingle > sharp > tight), 대표 뷰 선택, 병합, 첫마디 인용이 결정론적으로 동작한다', () => {
  const report = maps.parseDiscomfortReport({
    version: 1,
    entries: [
      {
        view: 'back_lumbar_pelvis',
        zone_id: 'lumbar_left',
        body_part_id: 'lower_back',
        side: 'L',
        symptom: 'tight',
      },
      {
        view: 'back_neck_shoulder',
        zone_id: 'scapula_medial_right',
        body_part_id: 'scapula',
        side: 'R',
        symptom: 'tingle',
        exercise_name: '엎드려 Y-레이즈',
      },
    ],
  });

  assert.equal(maps.maxDiscomfortSymptom(report), 'tingle');
  assert.equal(maps.pickTopDiscomfortEntry(report.entries).zone_id, 'scapula_medial_right');
  assert.equal(maps.pickPrimaryAnatomicalView(report), 'back_neck_shoulder');
  assert.deepEqual(maps.deriveDiscomfortAlertReasons(report.entries), ['numbness']);

  const merged = maps.mergeDiscomfortEntries(report.entries, [
    {
      ...report.entries[0],
      symptom: 'sharp',
      pain_score: 6,
    },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].symptom, 'sharp');

  const opening = maps.formatDiscomfortOpeningLine('김선영', report);
  assert.ok(opening.includes('김선영님'));
  assert.ok(opening.includes('엎드려 Y-레이즈'));
  assert.ok(opening.includes('날개뼈 안쪽 오른쪽 찌릿·저림'));
});
