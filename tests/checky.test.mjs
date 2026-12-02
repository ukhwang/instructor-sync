import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './load-module.mjs';

const states = loadModule('lib/checky/states.ts');
const zones = loadModule('lib/checky/zones.ts');
const scenes = loadModule('lib/checky/scenes.ts');
const policy = loadModule('lib/checky/motion-policy.ts');
const poses = loadModule('lib/checky/poses.ts');
const bus = loadModule('lib/checky/bus.ts');

const fixed = (value) => () => value;

test('체키 상태: 8종이 있고 머무는 시간은 6~8초 사이다', () => {
  assert.deepEqual([...states.CHECKY_STATES], ['idle', 'walk', 'peek', 'nudge', 'cheer', 'think', 'stretch', 'rest']);
  assert.equal(states.dwellFor(fixed(0)), 6000);
  assert.equal(states.dwellFor(fixed(1)), 8000);
  assert.equal(states.dwellFor(fixed(5)), 8000, '난수가 범위를 넘어도 8초를 넘지 않는다');
  for (const state of states.CHECKY_STATES) assert.ok(states.isCheckyState(state));
  assert.equal(states.isCheckyState('dance'), false);
});

test('체키 상태: 6~8초가 지나기 전 요청은 미뤘다가(pending) 시간이 지나면 적용한다', () => {
  const m0 = states.createMachine('idle', 0, fixed(0)); // 6초 머묾
  const early = states.requestState(m0, 'stretch', 2000, fixed(0));
  assert.equal(early.state, 'idle');
  assert.equal(early.pending, 'stretch');
  assert.equal(states.remainingDwell(early, 2000), 4000);

  // 더 낮은 우선순위 요청은 pending 을 덮지 않고, 더 높은 것은 덮는다.
  assert.equal(states.requestState(early, 'rest', 2500, fixed(0)).pending, 'stretch');
  assert.equal(states.requestState(early, 'nudge', 2500, fixed(0)).pending, 'nudge');

  assert.equal(states.tickMachine(early, 5999, fixed(0)), early, '시간 전에는 그대로');
  const later = states.tickMachine(early, 6000, fixed(0));
  assert.equal(later.state, 'stretch');
  assert.equal(later.pending, null);

  const free = states.requestState(later, 'peek', 6000 + 6000, fixed(0));
  assert.equal(free.state, 'peek', '머무는 시간이 끝났으면 바로 바뀐다');
});

test('체키 상태: urgent 는 즉시, walk 는 도착으로만 끝나고 도착 시 더 급한 pending 이 이긴다', () => {
  const m0 = states.createMachine('idle', 0, fixed(0));
  const cheer = states.requestState(m0, 'cheer', 100, fixed(0), 'urgent');
  assert.equal(cheer.state, 'cheer');

  const walking = states.requestState(cheer, 'walk', 200, fixed(0), 'urgent');
  assert.equal(walking.state, 'walk');
  assert.equal(states.remainingDwell(walking, 999999), Number.POSITIVE_INFINITY);
  const stillWalking = states.tickMachine(states.requestState(walking, 'think', 300, fixed(0)), 999999, fixed(0));
  assert.equal(stillWalking.state, 'walk', '걷는 중에는 시간이 지나도 바뀌지 않는다');

  assert.equal(states.arriveMachine(stillWalking, 'idle', 5000, fixed(0)).state, 'think', '로딩(think)이 도착 동작보다 우선');
  assert.equal(states.arriveMachine(walking, 'rest', 5000, fixed(0)).state, 'rest');
});

const LAYOUT = {
  width: 390,
  height: 844,
  safeTop: 0,
  safeBottom: 34,
  safeLeft: 0,
  safeRight: 0,
  floorY: 780, // 하단 탭바 윗선
  header: { x: 0, y: 0, w: 390, h: 64 },
  cards: [],
};

test('안전 구역: 하단 모서리는 탭바·safe-area 위에 놓이고 헤더 옆 구역이 생긴다', () => {
  const list = zones.buildZones(LAYOUT, 48, ['corner-left', 'corner-right', 'header', 'gutter']);
  const ids = list.map((zone) => zone.id);
  assert.deepEqual(ids, ['corner-left', 'corner-right', 'header']);
  for (const zone of list) {
    assert.ok(zone.y + 48 <= 780, `${zone.id} 가 탭바를 덮지 않는다`);
    assert.ok(zone.x >= 0 && zone.x + 48 <= 390, `${zone.id} 가 화면 안에 있다`);
  }
  const header = list.find((zone) => zone.kind === 'header');
  assert.ok(header.y >= 64, '헤더 아래');
});

test('안전 구역: 카드 옆 여백이 좁은 모바일에서는 카드 사이 틈을 쓰지 않고, 넓으면 쓴다', () => {
  const cards = [
    { x: 20, y: 120, w: 350, h: 120 },
    { x: 20, y: 260, w: 350, h: 120 },
  ];
  assert.equal(zones.buildZones({ ...LAYOUT, cards }, 48, ['gutter']).length, 0);
  const wide = { ...LAYOUT, width: 1200, cards: [{ x: 300, y: 120, w: 600, h: 120 }, { x: 300, y: 280, w: 600, h: 120 }] };
  const gutters = zones.buildZones(wide, 56, ['gutter']);
  assert.equal(gutters.length, 1);
  assert.ok(gutters[0].x >= 900, '카드 열 오른쪽 여백');
  assert.ok(gutters[0].y + 28 > 240 && gutters[0].y + 28 < 280, '두 카드 사이 높이');
});

test('안전 구역: 버튼·data-checky-avoid 와 겹치는 자리는 포기하고 다른 구역을, 모두 막히면 null', () => {
  const list = zones.buildZones(LAYOUT, 48, ['corner-left', 'corner-right']);
  const right = list.find((zone) => zone.id === 'corner-right');
  const left = list.find((zone) => zone.id === 'corner-left');
  const buttonOnRight = { x: right.x + 10, y: right.y + 10, w: 80, h: 44 };

  assert.equal(zones.isZoneClear(right, 48, [buttonOnRight]), false);
  assert.equal(zones.isZoneClear(right, 48, [{ x: right.x - 100, y: right.y, w: 96, h: 44 }]), false, '패딩(6px) 안쪽 근접도 겹침');
  for (let i = 0; i < 10; i += 1) {
    const r = i / 10;
    assert.equal(zones.chooseZone(list, 48, [buttonOnRight], () => r)?.id, 'corner-left');
  }
  assert.equal(zones.chooseZone(list, 48, [], fixed(0), 'corner-left')?.id, 'corner-right', '지금 자리는 피한다');
  const wall = { x: 0, y: left.y - 4, w: 390, h: 60 };
  assert.equal(zones.chooseZone(list, 48, [wall], fixed(0)), null);
});

test('이동 경로: 높이 차가 크면 화면 가장자리를 타고, 시간 배분은 0에서 1로 늘어난다', () => {
  const from = { x: 330, y: 718 };
  const to = { x: 330, y: 70 };
  const path = zones.planPath(from, to, LAYOUT, 48);
  assert.ok(path.every((point) => point.x === 330), '오른쪽 가장자리를 따라감');
  const across = zones.planPath({ x: 12, y: 718 }, { x: 330, y: 70 }, LAYOUT, 48);
  assert.equal(across.length, 3, '가로로 간 다음 세로로');
  const times = zones.pathTimes(across);
  assert.equal(times[0], 0);
  assert.equal(times.at(-1), 1);
  assert.ok(times.every((t, i) => i === 0 || t >= times[i - 1]));
  assert.ok(zones.walkSeconds(across) >= 1.2 && zones.walkSeconds(across) <= 6);
  assert.equal(zones.facingFor({ x: 0, y: 0 }, { x: 100, y: 0 }, -1), 1);
  assert.equal(zones.facingFor({ x: 0, y: 0 }, { x: 0, y: 100 }, -1), -1);
});

test('경로별 장면: /app·/demo 는 자유 배회, /h/* 는 하단 모서리 조용 모드, 그 외는 끔', () => {
  for (const path of ['/app', '/app/members', '/demo', '/demo/members']) {
    const scene = scenes.sceneForPath(path);
    assert.equal(scene.mode, 'coach', path);
    assert.equal(scene.nudgeAfterMs, 25000);
    assert.deepEqual([...scene.moveEveryMs], [8000, 20000]);
  }
  for (const path of ['/h/demo-token', '/h/abc123']) {
    const scene = scenes.sceneForPath(path);
    assert.equal(scene.mode, 'quiet', path);
    assert.deepEqual([...scene.zones], ['corner-left', 'corner-right']);
    assert.deepEqual([...scene.arrival], ['peek', 'idle']);
    assert.equal(scene.nudgeAfterMs, null);
  }
  for (const path of ['/', '/login', '/report/x', '/checky', '/application', null]) {
    assert.equal(scenes.sceneForPath(path).mode, 'off', String(path));
  }
  assert.equal(scenes.routeMayShowChecky('/checky'), true, '갤러리 토글용');
  assert.equal(scenes.routeMayShowChecky('/login'), false);
});

test('모션 정책: reduced-motion 은 정지 1프레임 + 0.2초 페이드, 숨김·화면 밖은 모두 멈춤', () => {
  const reduced = policy.resolveMotionPolicy({ reducedMotion: true, pageHidden: false, inView: true });
  assert.equal(reduced.loops, false);
  assert.equal(reduced.blink, false);
  assert.equal(reduced.poseTransition, 'fade');
  assert.equal(reduced.travel, 'fade');
  assert.equal(reduced.fadeSeconds, 0.2);

  for (const env of [
    { reducedMotion: false, pageHidden: true, inView: true },
    { reducedMotion: false, pageHidden: false, inView: false },
  ]) {
    const stopped = policy.resolveMotionPolicy(env);
    assert.equal(stopped.loops, false);
    assert.equal(stopped.blink, false);
    assert.equal(stopped.travel, 'none');
  }

  const held = policy.resolveMotionPolicy({ reducedMotion: false, pageHidden: false, inView: true, held: true });
  assert.equal(held.travel, 'none', '운동 진행 중·모달이면 이동하지 않는다');
  assert.equal(held.loops, false);

  const live = policy.resolveMotionPolicy({ reducedMotion: false, pageHidden: false, inView: true });
  assert.deepEqual([live.loops, live.blink, live.travel, live.poseTransition], [true, true, 'walk', 'spring']);
});

test('크기별 디테일: 24px 은 간소화(눈 크게), 선 굵기는 화면에서 1.35~2.25px', () => {
  assert.equal(policy.detailForSize(24), 'small');
  assert.equal(policy.detailForSize(64), 'full');
  assert.equal(policy.detailForSize(120), 'full');
  for (const size of [24, 32, 48, 64, 96, 120]) {
    const px = (policy.strokeForSize(size) * size) / 64;
    assert.ok(px >= 1.3 && px <= 2.3, `${size}px → ${px}px`);
  }
});

test('포즈: 8종 모두 팔·입 path 구조가 같아 morph 되고, 반복 동작은 중립값에서 시작한다', () => {
  const armShape = poses.pathShape(poses.armPath(poses.POSES.idle.armL));
  const mouthShape = poses.pathShape(poses.POSES.idle.mouth);
  for (const state of states.CHECKY_STATES) {
    const pose = poses.POSES[state];
    assert.ok(pose, state);
    assert.equal(poses.pathShape(poses.armPath(pose.armL)), armShape, `${state} armL`);
    assert.equal(poses.pathShape(poses.armPath(pose.armR)), armShape, `${state} armR`);
    assert.equal(poses.pathShape(pose.mouth), mouthShape, `${state} mouth`);
    for (const [part, track] of Object.entries(poses.LOOPS[state])) {
      for (const [key, values] of Object.entries(track.values)) {
        if (state === 'peek' && part === 'figure') continue; // 빼꼼은 숨은 자리에서 시작하는 게 의도
        assert.equal(values[0], poses.LOOP_NEUTRAL[part][key], `${state}.${part}.${key} 시작값`);
      }
      if (track.times) assert.equal(track.times.length, Object.values(track.values)[0].length, `${state}.${part} times`);
    }
  }
  assert.equal(poses.POSES.cheer.sparkle.opacity, 1, '환호에만 코발트 체크');
  assert.equal(poses.POSES.peek.ledge, 0, '빼꼼에만 가림막');
  assert.equal(poses.canBlink('stretch'), false);
  assert.equal(poses.canBlink('idle'), true);
});

test('checkyBus: 구독·해제가 되고, 한 리스너가 실패해도 다른 리스너와 화면 흐름은 계속된다', () => {
  const local = bus.createCheckyBus();
  const seen = [];
  const off = local.subscribe((message) => seen.push(message.type));
  local.subscribe(() => {
    throw new Error('boom');
  });
  assert.doesNotThrow(() => local.emit({ type: 'cheer' }));
  assert.deepEqual(seen, ['cheer']);
  off();
  local.emit({ type: 'cheer' });
  assert.deepEqual(seen, ['cheer']);
  assert.equal(local.listenerCount(), 1);
  assert.doesNotThrow(() => bus.checkyBus.emit({ type: 'think', on: true }), '레이어가 없어도 안전');
});
