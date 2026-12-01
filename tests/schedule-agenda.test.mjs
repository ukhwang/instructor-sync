import test from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './load-module.mjs';

const agenda = loadModule('lib/schedule-agenda.ts');

function lesson(id, startsAt, minutes = 50, status = 'scheduled') {
  const start = Date.parse(startsAt);
  return {
    id,
    memberId: `m-${id}`,
    memberName: `회원${id}`,
    startsAt,
    endsAt: new Date(start + minutes * 60_000).toISOString(),
    status,
    badge: 'none',
    homeworkSummary: '',
    latestPainScore: null,
    packageRemaining: 5,
    packageTotal: 10,
    pending: false,
  };
}

test('미래 날짜: 수업 사이 빈 시간을 한 줄로 접고 운영 시간 끝까지 채운다', () => {
  const now = new Date('2026-12-01T10:00:00+09:00');
  const rows = agenda.buildAgendaRows('2026-12-02', [
    lesson('b', '2026-12-02T19:00:00+09:00'),
    lesson('a', '2026-12-02T10:00:00+09:00', 60),
  ], now);
  assert.deepEqual(rows.map((row) => row.kind), ['gap', 'lesson', 'gap', 'lesson', 'gap']);
  assert.equal(rows[0].startMinute, 9 * 60);
  assert.equal(rows[0].endMinute, 10 * 60);
  assert.equal(rows[1].lesson.id, 'a');
  assert.equal(rows[2].startMinute, 11 * 60);
  assert.equal(rows[2].endMinute, 19 * 60);
  assert.equal(rows[4].startMinute, 19 * 60 + 50);
  assert.equal(rows[4].endMinute, 22 * 60);
});

test('오늘: 지난 시각엔 빈 시간을 만들지 않고 지금 선을 넣는다', () => {
  const now = new Date('2026-12-01T14:10:00+09:00');
  const rows = agenda.buildAgendaRows('2026-12-01', [
    lesson('a', '2026-12-01T10:00:00+09:00'),
    lesson('b', '2026-12-01T19:00:00+09:00'),
  ], now);
  assert.deepEqual(rows.map((row) => row.kind), ['lesson', 'now', 'gap', 'lesson', 'gap']);
  assert.equal(rows[2].startMinute, 14 * 60 + 30);
});

test('지난 날짜와 취소된 수업: 빈 시간 없음, 취소 수업 숨김', () => {
  const now = new Date('2026-12-03T09:00:00+09:00');
  const rows = agenda.buildAgendaRows('2026-12-01', [
    lesson('a', '2026-12-01T10:00:00+09:00'),
    lesson('c', '2026-12-01T12:00:00+09:00', 50, 'cancelled'),
  ], now);
  assert.deepEqual(rows.map((row) => row.kind), ['lesson']);
});

test('30분보다 짧은 틈은 예약 줄로 만들지 않는다', () => {
  const now = new Date('2026-11-30T09:00:00+09:00');
  const rows = agenda.buildAgendaRows('2026-12-02', [
    lesson('a', '2026-12-02T09:00:00+09:00', 50),
    lesson('b', '2026-12-02T10:00:00+09:00', 50),
  ], now);
  assert.deepEqual(rows.map((row) => row.kind), ['lesson', 'lesson', 'gap']);
});

test('한 달 달력은 월요일 시작 주들로 그 달을 덮는다', () => {
  const weeks = agenda.monthGridWeeks('2026-12-15');
  assert.equal(weeks[0][0], '2026-11-30');
  assert.equal(weeks.at(-1).includes('2026-12-31'), true);
  assert.ok(weeks.every((week) => week.length === 7));
  assert.equal(weeks.length, 5);
});

test('날짜별 묶음은 시간 순서이고 취소 수업을 뺀다', () => {
  const grouped = agenda.groupLessonsByDate([
    lesson('b', '2026-12-01T19:00:00+09:00'),
    lesson('a', '2026-12-01T10:00:00+09:00'),
    lesson('x', '2026-12-02T10:00:00+09:00', 50, 'cancelled'),
  ]);
  assert.deepEqual(grouped['2026-12-01'].map((item) => item.id), ['a', 'b']);
  assert.equal(grouped['2026-12-02'], undefined);
});

test('달 이동은 말일을 넘지 않는다', () => {
  assert.equal(agenda.shiftMonth('2026-01-31', 1), '2026-02-28');
  assert.equal(agenda.shiftMonth('2026-12-15', 1), '2027-01-15');
  assert.equal(agenda.shiftMonth('2026-01-15', -1), '2025-12-15');
  assert.equal(agenda.agendaDateLabel('2026-12-01'), '12월 1일 화요일');
});
