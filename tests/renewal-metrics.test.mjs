import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './load-module.mjs';

const metrics = loadModule('lib/renewal-metrics.ts');
const seed = loadModule('lib/demo-seed.ts');

const SAMPLE = {
  success: true,
  period: { from: '2026-11-11', to: '2026-12-08' },
  pain: {
    primaryBodyPartId: 'lower_back',
    first: 7,
    latest: 3,
    changeRate: -0.571,
    series: [
      { date: '2026-11-12', bodyPartId: 'lower_back', score: 7, kind: 'class' },
      { date: '2026-11-19', bodyPartId: 'lower_back', score: 5, kind: 'home' },
      { date: '2026-11-26', bodyPartId: 'knee', score: 4, kind: 'home' },
      { date: '2026-12-03', bodyPartId: 'lower_back', score: 3, kind: 'class' },
    ],
  },
  adherence: {
    last4Weeks: 0.85,
    done: 17,
    planned: 20,
    weekly: [
      { weekStart: '2026-11-09', done: 3, planned: 5 },
      { weekStart: '2026-12-07', done: 4, planned: 5 },
    ],
  },
  attendance: { rate: 0.667, completed: 2, noShow: 1 },
  measures: [
    {
      exerciseId: '00000000-0000-4000-8000-0000000000aa',
      name: '무릎 굽힘 ROM',
      unit: 'deg',
      betterDirection: 'up',
      target: null,
      series: [
        { date: '2026-11-12', value: 90 },
        { date: '2026-11-26', value: 120 },
      ],
    },
  ],
  reviewedCount: 6,
};

test('RPC 응답 계약을 Zod 로 검증한다', () => {
  const parsed = metrics.renewalMetricsSchema.safeParse(SAMPLE);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.pain.changeRate, -0.571);

  assert.equal(metrics.renewalMetricsSchema.safeParse({ ...SAMPLE, period: { from: '2026/11/11', to: '2026-12-08' } }).success, false);
  assert.equal(metrics.renewalMetricsSchema.safeParse({ ...SAMPLE, reviewedCount: 1.5 }).success, false);
  assert.equal(metrics.renewalMetricsSchema.safeParse({ ...SAMPLE, pain: { ...SAMPLE.pain, series: [] } }).success, true);
});

test('부위·단위 라벨과 변화율 표기', () => {
  assert.equal(metrics.bodyPartLabel('lower_back'), '허리');
  assert.equal(metrics.bodyPartLabel(null), '부위 미기록');
  assert.equal(metrics.bodyPartLabel('unknown_part'), 'unknown_part');
  assert.equal(metrics.unitLabel('deg'), '°');
  assert.equal(metrics.formatMeasureValue(120, 'deg'), '120°');
  assert.equal(metrics.formatMeasureValue(18, 'sec'), '18 초');
  assert.equal(metrics.formatChangeRate(-0.571), '−57%');
  assert.equal(metrics.formatChangeRate(0.5), '+50%');
  assert.equal(metrics.formatChangeRate(0), '0%');
  assert.equal(metrics.formatChangeRate(null), null);
  assert.equal(metrics.formatRatePercent(0.85), '85%');
  assert.equal(metrics.formatMonthDay('2026-12-07'), '12.7');
  assert.equal(metrics.formatPeriod({ from: '2026-11-11', to: '2026-12-08' }), '11.11 – 12.8');
  assert.equal(metrics.painChangeVerdict(-0.571), '나아짐');
  assert.equal(metrics.painChangeVerdict(0.1), '더 아픔');
  assert.equal(metrics.painChangeVerdict(0), '그대로');
});

test('통증 선은 기록이 많은 부위 최대 2개 + 부위 미기록 선', () => {
  const lines = metrics.painPlotLines(SAMPLE.pain.series);
  assert.deepEqual(lines.map((line) => line.label), ['허리', '무릎']);

  const withLegacy = metrics.painPlotLines([
    { date: '2026-11-12', bodyPartId: null, score: 6, kind: 'home' },
    { date: '2026-11-13', bodyPartId: 'knee', score: 5, kind: 'home' },
    { date: '2026-11-14', bodyPartId: 'knee', score: 4, kind: 'class' },
    { date: '2026-11-15', bodyPartId: 'neck', score: 3, kind: 'home' },
    { date: '2026-11-16', bodyPartId: 'neck', score: 2, kind: 'home' },
  ]);
  assert.deepEqual(withLegacy.map((line) => line.label), ['무릎', '목', '부위 미기록']);
  assert.equal(withLegacy[2].legacy, true);

  assert.deepEqual(metrics.classDatesOf(SAMPLE.pain.series), ['2026-11-12', '2026-12-03']);
});

test('빈 상태 판정과 측정 개선 방향', () => {
  assert.equal(metrics.isRenewalMetricsEmpty(metrics.renewalMetricsSchema.parse(SAMPLE)), false);

  const oneRecord = metrics.renewalMetricsSchema.parse({
    ...SAMPLE,
    pain: { ...SAMPLE.pain, series: [SAMPLE.pain.series[0]] },
    measures: [],
  });
  assert.equal(metrics.isRenewalMetricsEmpty(oneRecord), true);

  const up = metrics.measureSummary(SAMPLE.measures[0]);
  assert.deepEqual({ first: up.first, latest: up.latest, verdict: up.verdict }, { first: 90, latest: 120, verdict: '좋아짐' });

  const down = metrics.measureSummary({
    ...SAMPLE.measures[0],
    betterDirection: 'down',
    series: [{ date: '2026-11-12', value: 18 }, { date: '2026-11-26', value: 12 }],
  });
  assert.equal(down.verdict, '좋아짐');
  assert.equal(down.delta, -6);

  const unknown = metrics.measureSummary({ ...SAMPLE.measures[0], betterDirection: null });
  assert.equal(unknown.verdict, null);
});

test('데모 지표: 4주 통증 7→3 · 이행률 85% · ROM 90→120°', () => {
  const now = new Date('2026-12-09T04:28:19+09:00');
  const memberId = 'd3e0a000-0000-4000-8000-000000000001';
  const result = seed.buildDemoRenewalMetrics(memberId, now);

  assert.equal(metrics.renewalMetricsSchema.safeParse(result).success, true);
  assert.equal(result.pain.primaryBodyPartId, 'lower_back');
  assert.equal(result.pain.first, 7);
  assert.equal(result.pain.latest, 3);
  assert.equal(result.pain.changeRate, -0.571);
  assert.equal(result.adherence.last4Weeks, 0.85);
  assert.equal(result.adherence.done, 17);
  assert.equal(result.adherence.planned, 20);
  assert.equal(result.adherence.weekly.length, 8);
  assert.equal(result.adherence.weekly.at(-1).weekStart, '2026-12-07');
  assert.equal(result.attendance.rate, 1);
  assert.equal(result.reviewedCount, 6);

  const rom = result.measures[0];
  assert.equal(rom.name, '무릎 굽힘 ROM');
  assert.equal(rom.series[0].value, 90);
  assert.equal(rom.series.at(-1).value, 120);
  assert.equal(rom.target, 130);
  assert.equal(metrics.measureSummary(rom).verdict, '좋아짐');
  assert.equal(metrics.isRenewalMetricsEmpty(result), false);

  // 모든 기록 날짜는 기간 안이고 미래가 아니다.
  for (const point of [...result.pain.series, ...rom.series]) {
    assert.ok(point.date >= result.period.from && point.date <= result.period.to, point.date);
  }
});

test('데모 지표: 신규 회원은 빈 상태, 모르는 회원은 null', () => {
  const now = new Date('2026-12-09T04:28:19+09:00');
  const newbie = seed.buildDemoRenewalMetrics('d3e0a000-0000-4000-8000-000000000003', now);
  assert.equal(metrics.isRenewalMetricsEmpty(newbie), true);
  assert.equal(newbie.pain.series.length, 1);
  assert.equal(newbie.attendance.rate, 1);

  assert.equal(seed.buildDemoRenewalMetrics('00000000-0000-4000-8000-000000000000', now), null);
});

test('데모 지표: 이행률이 낮은 회원도 계약을 지킨다', () => {
  const now = new Date('2026-12-09T04:28:19+09:00');
  const result = seed.buildDemoRenewalMetrics('d3e0a000-0000-4000-8000-000000000002', now);
  assert.equal(metrics.renewalMetricsSchema.safeParse(result).success, true);
  assert.equal(result.adherence.done, 8);
  assert.equal(result.adherence.planned, 16);
  assert.equal(result.adherence.last4Weeks, 0.5);
  assert.equal(result.attendance.rate, 0.9);
  for (const week of result.adherence.weekly) assert.ok(week.done <= week.planned);
});
