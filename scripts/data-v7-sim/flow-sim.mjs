// 데이터 v7 흐름 시뮬레이션 — 실제 마이그레이션 + 앱이 부르는 실제 RPC 로 가상 PT 센터를 몇 주씩 돌린다.
//
//  * DB: supabase/migrations 전체를 PGlite 에 적용 (운영과 같은 SQL). 합성 데이터만 쓴다.
//  * 시간: Date.now 를 가상 시계로 바꿔 DB 의 now()/clock_timestamp() 도 함께 흐르게 한다 (앞으로만 감).
//  * 호출: 원장은 authenticated(auth.uid = 원장), 회원은 anon(토큰). 앱과 같은 RPC 만 부른다.
//    준비 단계(센터·원장·회원 등록, 센터 동작 등록)만 테이블에 직접 쓴다.
//  * 오라클: 호출마다 "규칙상 성공/거절"을 JS 로 따로 계산해 DB 결과와 비교한다.
//  * 끝나면 테이블 사이 연결을 SQL 로 전수 검사하고, 원장별 RLS 격리를 확인한다.
//
// 실행: node scripts/data-v7-sim/flow-sim.mjs            (시나리오 100개)
//       FROM=1 TO=10 OUT=/tmp/sim.json node scripts/data-v7-sim/flow-sim.mjs

// ── 가상 시계 (PGlite 의 시간도 Date.now 를 따른다). 반드시 PGlite import 전에 ──
const realNow = Date.now.bind(Date);
let advance = 0; // 기준 DB 는 실제 시각에 만든다 (시드 동작의 검토일이 미래가 되지 않게). 시나리오는 그 뒤로만 흐른다.
Date.now = () => realNow() + advance;
const pad = (n) => String(n).padStart(2, '0');
function setClock(day, hh, mm = 0) {
  const target = Date.parse(`${day}T${pad(hh)}:${pad(mm)}:00+09:00`);
  const cur = Date.now();
  if (target < cur - 1000) throw new Error(`clock would move backward: ${new Date(cur).toISOString()} → ${day} ${hh}:${mm}`);
  advance += Math.max(0, target - cur);
}

const { PGlite } = await import('@electric-sql/pglite');
const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto');
const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
const { readFileSync, readdirSync, writeFileSync } = await import('node:fs');

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const EXT = { pgcrypto, btree_gist };

// ── 날짜 도우미 (서울 날짜 문자열) ────────────────────────────────────────────
const D = (s) => Date.parse(`${s}T00:00:00+09:00`);
const iso = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (s, n) => iso(D(s) + n * 86400e3);
const dow = (s) => new Date(D(s) + 9 * 3600e3).getUTCDay(); // 0=일
const todayStr = () => iso(Date.now());

// ── 공통 기준 DB 한 번 만들고 시나리오마다 복제 ───────────────────────────────
async function buildBase() {
  const db = await PGlite.create({ extensions: EXT });
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE unprivileged;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('test.actor', true), '')::uuid $$;
    -- Supabase 기본 권한: public 의 새 테이블·함수·시퀀스는 anon·authenticated 에 자동 부여된다 (RLS·REVOKE 가 막아야 함)
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
    GRANT USAGE ON SCHEMA public TO anon, authenticated;`);
  for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
  const dump = await db.dumpDataDir('none');
  await db.close();
  return dump;
}

const PARTS = ['neck', 'shoulder', 'wrist', 'lower_back', 'hip', 'knee', 'ankle'];
const NEW_NAMES = ['폼롤러 흉추 신전', '밴드 풀 어파트', '힐 슬라이드', '스텝 다운', '월 시트', '사이드 플랭크', '굿모닝', '토 요가'];

async function runScenario(sn, baseDump, startDay) {
  let seed = 7919 * sn + 104729;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const chance = (p) => rnd() < p;
  const uid = () => crypto.randomUUID();

  setClock(addDays(startDay, -1), 6);
  const db = await PGlite.create({ loadDataDir: baseDump, extensions: EXT });
  const q = async (sql, p = []) => (await db.query(sql, p)).rows;

  const st = { 시나리오: sn, 시작: startDay, 호출: 0, 성공: 0, 거절: 0, 예상밖: 0 };
  const ev = {}; const bump = (k) => { ev[k] = (ev[k] || 0) + 1; };
  const reasons = {}; const unexpected = [];

  // 역할 전환 후 RPC 1개 호출 → {ok, reason, res}
  async function rpc(kind, actor, sql, params, expectOk, expectReason = null) {
    st.호출++; bump(kind);
    let res = null; let thrown = null;
    await db.query("SELECT set_config('test.actor', $1, false)", [actor ?? '']);
    await db.exec(`SET ROLE ${actor ? 'authenticated' : 'anon'}`);
    try { res = (await db.query(sql, params)).rows[0]?.r ?? null; } catch (e) { thrown = e.message.split('\n')[0]; }
    finally { await db.exec('RESET ROLE'); }
    const ok = !thrown && (res?.success === undefined ? true : res.success === true);
    const reason = thrown ? `throw:${thrown}` : (ok ? null : res?.reason);
    if (ok) st.성공++; else { st.거절++; reasons[`${kind} → ${reason}`] = (reasons[`${kind} → ${reason}`] || 0) + 1; }
    const reasonOk = ok || !expectReason || reason === expectReason;
    if (ok !== expectOk || !reasonOk) {
      st.예상밖++;
      unexpected.push({ 시나리오: sn, 날짜: todayStr(), 요청: kind, 기대: expectOk ? '성공' : `거절${expectReason ? `(${expectReason})` : ''}`, 결과: ok ? '성공' : reason });
    }
    return { ok, reason, res };
  }

  // ── 준비: 센터 · 원장 · 회원 ──────────────────────────────────────────────
  const nC = 2 + Math.floor(rnd() * 3);
  const centers = []; const trainers = []; const members = [];
  for (let c = 0; c < nC; c++) {
    const cid = uid(); centers.push(cid);
    await q(`INSERT INTO public.centers(id, name) VALUES ($1, $2)`, [cid, `합성 센터 ${c + 1}`]);
    const nt = chance(0.35) ? 2 : 1;
    for (let k = 0; k < nt; k++) {
      const t = { id: uid(), center: cid, review: 0.5 + rnd() * 0.45 };
      trainers.push(t);
      await q(`INSERT INTO auth.users(id) VALUES ($1)`, [t.id]);
      await q(`UPDATE public.profiles SET center_id = $2 WHERE id = $1`, [t.id, cid]);
      const nm = 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < nm; i++) {
        const m = { id: uid(), trainer: t.id, center: cid, idx: i, hour: 9 + 2 * i,
          days: pick([[1], [2], [1, 4], [2, 5], [1, 3, 5], [3]]), adherence: 0.15 + rnd() * 0.8,
          absent: rnd() * 0.08, postpone: rnd() * 0.1, cancel: rnd() * 0.05, noshow: rnd() * 0.12,
          painBase: 1 + Math.floor(rnd() * 5), plans: [], conds: [], lastMeasure: null };
        members.push(m);
        await q(`INSERT INTO public.members(id, trainer_id, name, phone, package_total, package_remaining, center_id)
          VALUES ($1, $2, $3, '', 60, 60, $4)`, [m.id, t.id, `합성 회원 ${members.length}`, cid]);
      }
    }
  }
  const trainerOf = (id) => trainers.find((t) => t.id === id);

  // ── 동작: 공통 라이브러리(공개) + 센터 동작 ────────────────────────────────
  const lib = (await q(`SELECT id FROM public.exercise_catalog WHERE center_id IS NULL AND status = 'published' ORDER BY name`)).map((r) => r.id);
  const ex = new Map(); // id → {center, author, shared, source, parts}
  for (const id of lib) ex.set(id, { center: null, author: null, shared: false, source: null, parts: 0 });
  async function registerOwn(t) {
    const id = uid(); const name = `${pick(NEW_NAMES)} ${id.slice(0, 4)}`;
    await db.query("SELECT set_config('test.actor', $1, false)", [t.id]);
    await db.exec('SET ROLE authenticated');
    try {
      await db.query(`INSERT INTO public.exercise_catalog(id, name, status, center_id) VALUES ($1, $2, 'draft', $3)`, [id, name, t.center]);
      const parts = chance(0.85) ? [...new Set([pick(PARTS), pick(PARTS)])] : [];
      for (const p of parts) await db.query(`INSERT INTO public.exercise_body_parts(exercise_id, body_part_id, role) VALUES ($1, $2, 'strengthen')`, [id, p]);
      ex.set(id, { center: t.center, author: t.id, shared: false, source: null, parts: parts.length });
    } finally { await db.exec('RESET ROLE'); }
    bump('센터 동작 등록');
  }
  for (const t of trainers) for (let k = Math.floor(rnd() * 3); k > 0; k--) await registerOwn(t);
  const usable = (t) => [...ex].filter(([, e]) => e.center === null || e.center === t.center).map(([id]) => id);

  // 오라클 상태
  const lessons = new Map(); // id → {member, trainer, start, end, status}
  const plans = new Map(); // id → {member, trainer, created, expires(ms), state, ends, items:Set, token, records:Set(day)}
  const imports = new Map(); // `${src}|${trainer}` → {id, copy}
  const usedImport = new Set();
  const points = new Map(trainers.map((t) => [t.id, 0]));
  const reviewed = new Set();
  const condition = new Map(); // id → {member, state, started, ended}
  const targetLinks = new Set(); // `${plan}|${cond}`

  function busy(trainer, start, end, ignoreId = null) {
    for (const [id, l] of lessons) {
      if (id === ignoreId || l.trainer !== trainer || l.status === 'cancelled' || l.status === 'postponed') continue;
      if (start < l.end && l.start < end) return true;
    }
    return false;
  }
  async function addLessons(m, day, hour, weeks, kind = '수업 예약') {
    const start = Date.parse(`${day}T${pad(hour)}:00:00+09:00`); const series = uid();
    let conflict = false;
    for (let w = 0; w <= weeks; w++) if (busy(m.trainer, start + w * 7 * 86400e3, start + w * 7 * 86400e3 + 50 * 60e3)) conflict = true;
    const r = await rpc(kind, m.trainer, 'SELECT public.create_lessons($1,$2,$3::timestamptz,50,$4) AS r',
      [series, m.id, new Date(start).toISOString(), weeks], !conflict);
    if (r.ok) for (const l of await q(`SELECT id, starts_at, ends_at FROM public.lessons WHERE series_id = $1`, [series])) {
      lessons.set(l.id, { member: m.id, trainer: m.trainer, start: new Date(l.starts_at).getTime(), end: new Date(l.ends_at).getTime(), status: 'scheduled' });
    }
    return r.ok;
  }

  const weeks = 4 + Math.floor(rnd() * 8);
  const endDay = addDays(startDay, weeks * 7 - 1);
  setClock(addDays(startDay, -1), 22);

  // 시작 전날 밤: 몸 상태 · 신체 측정 · 정기 수업 예약
  for (const m of members) {
    for (let k = chance(0.85) ? 1 + (chance(0.3) ? 1 : 0) : 0; k > 0; k--) {
      const part = pick(PARTS); const started = addDays(startDay, -Math.floor(rnd() * 60));
      const r = await rpc('몸 상태 등록', m.trainer, 'SELECT public.upsert_member_condition($1,$2,$3,$4,$5,$6::date,$7,$8) AS r',
        [m.id, part, 'pain', pick(['mild', 'moderate', 'severe']), null, started, null, uid()], true);
      if (r.ok && !condition.has(r.res.condition.id)) {
        condition.set(r.res.condition.id, { member: m.id, state: 'active', started, ended: null });
        m.conds.push(r.res.condition.id);
      }
    }
    const r = await rpc('신체 측정', m.trainer, 'SELECT public.add_member_body_measurement($1,$2::date,$3,$4) AS r',
      [m.id, addDays(startDay, -1), 150 + Math.floor(rnd() * 40), 45 + Math.floor(rnd() * 45)], true);
    if (r.ok) m.lastMeasure = addDays(startDay, -1);
    for (const wd of m.days) {
      let first = startDay; while (dow(first) !== wd) first = addDays(first, 1);
      const left = Math.floor((D(endDay) - D(first)) / (7 * 86400e3));
      if (left >= 0) await addLessons(m, first, m.hour, left);
    }
  }

  function planItems(t, n, forceForeign = false) {
    const pool = usable(t);
    const chosen = [...new Set(Array.from({ length: n }, () => pick(pool)))];
    if (forceForeign) {
      const foreign = [...ex].filter(([, e]) => e.center && e.center !== t.center).map(([id]) => id);
      if (foreign.length) chosen.push(pick(foreign));
    }
    return chosen;
  }
  function planPayload(ids, day) {
    return {
      why: '합성 숙제 이유', token: `sim${uid().replace(/-/g, '')}`,
      token_expires_at: new Date(Date.now() + 21 * 86400e3).toISOString(),
      items: ids.map((id, i) => {
        const e = ex.get(id);
        return { order_index: i + 1, name: `합성 동작 ${i + 1}`, cue: '', target_sets: 3, target_reps: '10회', effort_kind: 'reps', reps: 10,
          ...(e.center === null ? { exercise_snapshot: { source: 'database', exercise_id: id, content_version: 1 } } : {}),
          exercise_id: id, frequency_kind: 'daily', starts_on: day };
      }),
    };
  }
  const activePlan = (m) => m.plans.map((id) => plans.get(id)).find((p) => p.state === 'active');
  const latestPlan = (m) => m.plans.length ? plans.get(m.plans[m.plans.length - 1]) : null;

  // ── 하루씩 ───────────────────────────────────────────────────────────────
  for (let day = startDay; D(day) <= D(endDay); day = addDays(day, 1)) {
    // 00:30 지난 '예정' 예약 → 노쇼 (예약 작업 대신 관리자 호출)
    setClock(day, 0, 30);
    let expectNoShow = 0;
    for (const l of lessons.values()) if (l.status === 'scheduled' && iso(l.end) < day) { l.status = 'no_show'; expectNoShow++; }
    const ns = (await q('SELECT public.data_v7_auto_no_show($1::date) AS n', [day]))[0].n;
    st.호출++; bump('노쇼 자동 처리');
    if (ns !== expectNoShow) { st.예상밖++; unexpected.push({ 시나리오: sn, 날짜: day, 요청: '노쇼 자동 처리', 기대: expectNoShow, 결과: ns }); }

    // 07:00 회원 사전 체크 (오늘 수업 있는 회원)
    setClock(day, 7);
    const todays = [...lessons].filter(([, l]) => iso(l.start) === day && l.status === 'scheduled').sort((a, b) => a[1].start - b[1].start);
    for (const [, l] of todays) {
      const m = members.find((x) => x.id === l.member); const p = latestPlan(m);
      if (!p || !chance(0.6)) continue;
      const now = Date.now();
      const upcoming = [...lessons.values()].some((x) => x.member === m.id && x.trainer === p.trainer && x.status === 'scheduled' && x.start > now);
      const expected = now < p.expires && upcoming;
      await rpc('사전 체크', null, 'SELECT public.save_lesson_precheck($1,$2,$3,$4) AS r',
        [p.token, pick(['good', 'ok', 'bad']), Math.floor(rnd() * 8), uid()], expected,
        now >= p.expires ? 'expired' : (upcoming ? null : 'no_upcoming_lesson'));
    }

    // 수업 시간대: 끝난 뒤 처리
    for (const [lid, l] of todays) {
      if (l.status !== 'scheduled') continue;
      const m = members.find((x) => x.id === l.member); const t = trainerOf(m.trainer);
      const endHour = new Date(l.end + 9 * 3600e3);
      setClock(day, endHour.getUTCHours(), endHour.getUTCMinutes() + 5);
      const r = rnd();
      if (r < m.absent) { // 결석
        const res = await rpc('출석: 결석', t.id, 'SELECT public.set_lesson_status($1,$2) AS r', [lid, 'absent'], true);
        if (res.ok) l.status = 'absent';
        if (chance(0.3)) await rpc('결석 수업 마무리 시도', t.id, 'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4) AS r',
          [lid, '[]', null, uid()], false, 'invalid_status');
        continue;
      }
      if (r < m.absent + m.postpone) { // 연기 → 이틀 뒤 같은 시간 새 예약
        const res = await rpc('출석: 연기', t.id, 'SELECT public.set_lesson_status($1,$2) AS r', [lid, 'postponed'], true);
        if (res.ok) l.status = 'postponed';
        const nd = addDays(day, 2);
        if (D(nd) <= D(endDay)) await addLessons(m, nd, chance(0.5) ? m.hour : 19, 0, '연기 후 새 예약');
        if (chance(0.3)) await rpc('연기 수업 마무리 시도', t.id, 'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4) AS r',
          [lid, '[]', null, uid()], false, 'invalid_status');
        continue;
      }
      if (r < m.absent + m.postpone + m.cancel) {
        const res = await rpc('출석: 취소', t.id, 'SELECT public.set_lesson_status($1,$2) AS r', [lid, 'cancelled'], true);
        if (res.ok) l.status = 'cancelled';
        continue;
      }
      if (r < m.absent + m.postpone + m.cancel + m.noshow) continue; // 원장이 처리 안 한 노쇼 → 다음 날 자동

      // 출석: 수업 마무리 (+ 새 플랜)
      const needPlan = !latestPlan(m);
      const newPlan = needPlan || chance(0.3);
      const hasForeign = [...ex].some(([, e]) => e.center && e.center !== t.center);
      const foreign = newPlan && hasForeign && chance(0.05);
      const planIds = newPlan ? planItems(t, 1 + Math.floor(rnd() * 3), foreign) : null;
      const classIds = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(usable(t))))];
      const classItems = classIds.map((id) => ({ exercise_id: id, completed: true, done_reps: 10,
        ...(chance(0.25) ? { pain_score: Math.min(10, m.painBase + Math.floor(rnd() * 5)), pain_body_part_id: pick(PARTS), numbness: chance(0.05) } : {}) }));
      const payload = newPlan ? planPayload(planIds, day) : null;
      const expectOk = !foreign;
      const res = await rpc(foreign ? '수업 마무리(남의 센터 동작 플랜)' : (newPlan ? '수업 마무리 + 새 플랜' : '수업 마무리'), t.id,
        'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4) AS r',
        [lid, JSON.stringify(classItems), payload ? JSON.stringify(payload) : null, uid()], expectOk, foreign ? 'invalid_plan' : null);
      if (!res.ok) continue;
      l.status = 'completed';
      let targetPlan;
      if (newPlan) {
        const pid = res.res.plan.id;
        for (const p of m.plans.map((id) => plans.get(id))) if (p.state === 'active') {
          const last = [...p.records].sort().pop() ?? null;
          const cands = [p.ends && p.ends < addDays(day, -1) ? p.ends : addDays(day, -1), p.created, last].filter(Boolean).sort();
          p.state = 'ended'; p.ends = cands[cands.length - 1];
          p.expires = Math.min(p.expires, D(addDays(p.ends, 8))); // v7: 끝난 플랜 링크는 종료일 + 7일까지
        }
        // v7: 진행 중 플랜 링크는 만든 시각 + 180일 이상
        plans.set(pid, { member: m.id, trainer: t.id, created: day, expires: Math.max(Date.parse(payload.token_expires_at), Date.now() + 180 * 86400e3), state: 'active', ends: null,
          items: new Set(planIds), token: payload.token, records: new Set() });
        m.plans.push(pid);
        for (const id of planIds) {
          const e = ex.get(id);
          if (e.source) { const g = imports.get(`${e.source}|${e.author}`); if (g && !usedImport.has(g.id)) { usedImport.add(g.id); const a = ex.get(e.source).author; points.set(a, points.get(a) + 2); } }
        }
        targetPlan = pid;
        // 플랜 대상 몸 상태
        const conds = m.conds.filter((c) => condition.get(c).state !== 'ended');
        const endedConds = m.conds.filter((c) => condition.get(c).state === 'ended');
        if (conds.length || endedConds.length) {
          const pickEnded = endedConds.length && chance(0.2);
          const list = (pickEnded ? [...conds, pick(endedConds)] : conds).map((c) => ({ condition_id: c, goal: '통증 감소' }));
          if (list.length) {
            const tr = await rpc(pickEnded ? '플랜 대상(관리 종료 포함)' : '플랜 대상', t.id, 'SELECT public.set_plan_targets($1,$2::jsonb) AS r',
              [pid, JSON.stringify(list)], !pickEnded, pickEnded ? 'condition_ended' : null);
            if (tr.ok) for (const x of list) targetLinks.add(`${pid}|${x.condition_id}`);
          }
        }
      } else targetPlan = latestPlan(m) && m.plans[m.plans.length - 1];
      plans.get(targetPlan).records.add(day);
      if (chance(0.03)) { // 다른 원장이 이 플랜 대상을 바꾸려는 시도
        const other = trainers.find((x) => x.id !== t.id);
        if (other) await rpc('남의 플랜 대상 변경', other.id, 'SELECT public.set_plan_targets($1,$2::jsonb) AS r', [targetPlan, '[]'], false, 'plan_not_found');
      }
    }

    // 같은 날 두 번째 수업 (가끔)
    for (const m of members) if (chance(0.01)) {
      if (Date.now() > Date.parse(`${day}T19:00:00+09:00`)) continue;
      setClock(day, 19, 0);
      const ok = await addLessons(m, day, 19, 0, '추가 수업 예약');
      if (!ok) continue;
      const [lid] = [...lessons].filter(([, l]) => l.member === m.id && iso(l.start) === day && new Date(l.start + 9 * 3600e3).getUTCHours() === 19 && l.status === 'scheduled').map(([id]) => id);
      setClock(day, 19, 55);
      if (!latestPlan(m)) continue;
      const res = await rpc('같은 날 두 번째 수업 마무리', m.trainer, 'SELECT public.complete_lesson_with_plan($1,$2::jsonb,$3::jsonb,$4) AS r',
        [lid, JSON.stringify([{ exercise_id: pick(usable(trainerOf(m.trainer))), completed: true }]), null, uid()], true);
      if (res.ok) { lessons.get(lid).status = 'completed'; plans.get(m.plans[m.plans.length - 1]).records.add(day); bump('같은 날 수업 2번'); }
    }

    // 21:00 회원 숙제 (토큰 링크)
    setClock(day, 21);
    for (const m of members) {
      const p = activePlan(m);
      if (!p || !chance(m.adherence)) continue;
      const kinds = rnd();
      let token = p.token; let pday = day; let ids = [...p.items].filter(() => chance(0.8)); let plan = p; let kind = '숙제 기록';
      if (!ids.length) ids = [[...p.items][0]];
      if (kinds < 0.05 && m.plans.length > 1) { plan = plans.get(m.plans[m.plans.length - 2]); token = plan.token; ids = [[...plan.items][0]]; kind = '옛 플랜 링크로 기록'; }
      else if (kinds < 0.08) { pday = addDays(day, -1); kind = '어제 것 늦게 기록'; }
      else if (kinds < 0.10) { pday = addDays(day, 1); kind = '미래 날짜 기록'; }
      else if (kinds < 0.12) { ids = [...ids, pick(lib.filter((x) => !p.items.has(x)))]; kind = '플랜에 없는 동작 기록'; }
      const items = ids.map((id) => ({ exercise_id: id, completed: chance(0.85),
        ...(chance(0.3) ? { pain_score: Math.min(10, Math.max(0, m.painBase + Math.floor(rnd() * 6) - 2)), pain_body_part_id: pick(PARTS), numbness: chance(0.03) } : {}) }));
      const now = Date.now();
      let expected = true; let why = null;
      if (now >= plan.expires) { expected = false; why = 'expired'; }
      else if (D(pday) > D(day) || D(pday) < D(plan.created)) { expected = false; why = 'invalid_performed_on'; }
      else if (plan.state === 'ended' && plan.ends && pday > plan.ends) { expected = false; why = 'plan_ended'; }
      else if (ids.some((id) => !plan.items.has(id))) { expected = false; why = 'exercise_not_in_plan'; }
      const req = uid(); const feel = pick(['good', 'uneasy', 'hurt']);
      const res = await rpc(kind, null, 'SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6) AS r',
        [token, pday, JSON.stringify(items), feel, null, req], expected, why);
      if (res.ok) plan.records.add(pday);
      if (res.ok && chance(0.06)) {
        const again = await rpc('숙제 재전송(같은 요청)', null, 'SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6) AS r',
          [token, pday, JSON.stringify(items), feel, null, req], true);
        if (again.ok && JSON.stringify(again.res) !== JSON.stringify(res.res)) { st.예상밖++; unexpected.push({ 시나리오: sn, 요청: '숙제 재전송(같은 요청)', 기대: '같은 응답', 결과: '다른 응답' }); }
      }
      if (res.ok && chance(0.05)) await rpc('같은 날 다시 기록', null, 'SELECT public.submit_workout($1,$2::date,$3::jsonb,$4,$5,$6) AS r',
        [token, pday, JSON.stringify(items.slice(0, 1)), 'good', null, uid()], true);
    }

    // 22:00 원장 업무
    setClock(day, 22);
    for (const t of trainers) {
      if (chance(t.review)) {
        const ids = (await q(`SELECT id FROM public.workouts WHERE trainer_id = $1 AND reviewed_at IS NULL ORDER BY performed_on LIMIT 50`, [t.id])).map((r) => r.id);
        if (ids.length) {
          const r = await rpc('기록 확인', t.id, 'SELECT public.review_workouts($1::uuid[],$2,$3) AS r', [ids, chance(0.5) ? '잘하셨어요' : null, uid()], true);
          if (r.ok) ids.forEach((i) => reviewed.add(i));
        }
        const alerts = (await q(`SELECT id FROM public.risk_alerts WHERE trainer_id = $1 AND acked_at IS NULL LIMIT 5`, [t.id])).map((r) => r.id);
        for (const a of alerts) await rpc('위험 알림 확인', t.id, 'SELECT public.ack_risk_alert($1,$2) AS r', [a, '연락함'], true);
      }
      if (chance(0.02)) { // 남의 기록 확인 시도
        const other = (await q(`SELECT id FROM public.workouts WHERE trainer_id <> $1 LIMIT 1`, [t.id]))[0];
        if (other) await rpc('남의 기록 확인', t.id, 'SELECT public.review_workouts($1::uuid[],$2,$3) AS r', [[other.id], null, uid()], false, 'workout_not_found');
      }
      // 동작 공유 · 가져오기
      if (chance(0.04)) await registerOwn(t);
      if (chance(0.08)) {
        const mine = [...ex].filter(([, e]) => e.author === t.id && !e.source);
        const k = rnd();
        if (k < 0.7 && mine.length) {
          const [id, e] = pick(mine);
          const exp = e.parts > 0;
          const r = await rpc(e.shared ? '공유(이미 공유 중)' : '동작 공유', t.id, 'SELECT public.share_exercise($1) AS r', [id], exp, exp ? null : 'body_parts_required');
          if (r.ok) e.shared = true;
        } else if (k < 0.85) {
          await rpc('공통 동작 공유 시도', t.id, 'SELECT public.share_exercise($1) AS r', [pick(lib)], false, 'not_own_exercise');
        } else {
          const copies = [...ex].filter(([, e]) => e.author === t.id && e.source);
          if (copies.length) await rpc('복사본 공유 시도', t.id, 'SELECT public.share_exercise($1) AS r', [pick(copies)[0]], false, 'copy_cannot_be_shared');
        }
      }
      if (chance(0.03)) {
        const sh = [...ex].filter(([, e]) => e.author === t.id && e.shared);
        if (sh.length) { const [id, e] = pick(sh); const r = await rpc('공유 취소', t.id, 'SELECT public.unshare_exercise($1) AS r', [id], true); if (r.ok) e.shared = false; }
      }
      if (chance(0.12)) {
        const k = rnd(); let id; let kind; let exp; let why = null;
        const sharedOther = [...ex].filter(([, e]) => e.shared && e.center !== t.center);
        const sharedMine = [...ex].filter(([, e]) => e.shared && e.center === t.center);
        const privOther = [...ex].filter(([, e]) => !e.shared && e.center && e.center !== t.center && !e.source);
        if (k < 0.7 && sharedOther.length) { [id] = pick(sharedOther); kind = '가져오기'; }
        else if (k < 0.8 && sharedMine.length) { [id] = pick(sharedMine); kind = '우리 센터 동작 가져오기'; }
        else if (privOther.length) { [id] = pick(privOther); kind = '공유 안 된 동작 가져오기'; }
        else continue;
        const e = ex.get(id); const already = imports.get(`${id}|${t.id}`);
        if (already) { exp = true; kind = '가져오기 재시도'; }
        else if (!e.shared) { exp = false; why = 'exercise_not_shared'; }
        else if (e.center === t.center) { exp = false; why = 'own_center_exercise'; }
        else exp = true;
        const r = await rpc(kind, t.id, 'SELECT public.import_exercise($1) AS r', [id], exp, why);
        if (r.ok && !r.res.alreadyImported) {
          imports.set(`${id}|${t.id}`, { id: r.res.importId, copy: r.res.copyExerciseId });
          ex.set(r.res.copyExerciseId, { center: t.center, author: t.id, shared: false, source: id, parts: e.parts });
          points.set(e.author, points.get(e.author) + 1);
        }
        if (r.ok && already && r.res.copyExerciseId !== already.copy) { st.예상밖++; unexpected.push({ 시나리오: sn, 요청: '가져오기 재시도', 기대: '같은 복사본', 결과: '다른 복사본' }); }
      }
    }
    // 몸 상태 평가 · 관리 · 측정
    for (const m of members) {
      for (const cid of m.conds) {
        const c = condition.get(cid);
        if (chance(1 / 7)) {
          const r = await rpc(c.state === 'ended' ? '관리 종료 후 평가 시도' : '몸 상태 평가', m.trainer,
            'SELECT public.assess_member_condition($1,$2,$3::date,$4::smallint) AS r', [cid, pick(['mild', 'moderate', 'severe']), day, Math.floor(rnd() * 8)],
            c.state !== 'ended', c.state === 'ended' ? 'condition_ended' : null);
          void r;
        }
        if (c.state !== 'ended' && chance(0.015)) {
          const to = c.state === 'maintenance' ? pick(['active', 'ended']) : pick(['maintenance', 'ended']);
          const r = await rpc(`관리 상태 → ${to}`, m.trainer, 'SELECT public.set_member_condition_care($1,$2,$3::date) AS r', [cid, to, day], true);
          if (r.ok) { c.state = to; if (to === 'ended') c.ended = day; }
        } else if (c.state !== 'ended' && chance(0.004)) {
          const r = await rpc('해결 처리(기존 경로)', m.trainer, 'SELECT public.resolve_member_condition($1,$2::date,$3) AS r', [cid, day, uid()], true);
          if (r.ok) { c.state = 'ended'; c.ended = day; }
        } else if (c.state === 'ended' && chance(0.01)) {
          await rpc('관리 종료 되돌리기 시도', m.trainer, 'SELECT public.set_member_condition_care($1,$2,$3::date) AS r', [cid, 'active', day], false, 'condition_ended');
        }
      }
      if (chance(0.01)) { // 새로 생긴 몸 상태
        const r = await rpc('새 몸 상태', m.trainer, 'SELECT public.upsert_member_condition($1,$2,$3,$4,$5,$6::date,$7,$8) AS r',
          [m.id, pick(PARTS), pick(['pain', 'rom_limit']), 'mild', null, day, null, uid()], true);
        if (r.ok && !condition.has(r.res.condition.id)) { condition.set(r.res.condition.id, { member: m.id, state: 'active', started: day, ended: null }); m.conds.push(r.res.condition.id); }
      }
      if (m.lastMeasure && D(day) - D(m.lastMeasure) >= 28 * 86400e3) {
        const h = 150 + Math.floor(rnd() * 40); const w = 45 + Math.floor(rnd() * 45);
        const r = await rpc('신체 측정', m.trainer, 'SELECT public.add_member_body_measurement($1,$2::date,$3,$4) AS r', [m.id, day, h, w], true);
        if (r.ok) { m.lastMeasure = day; if (chance(0.2)) await rpc('신체 측정 재전송', m.trainer, 'SELECT public.add_member_body_measurement($1,$2::date,$3,$4) AS r', [m.id, day, h, w], true); }
        if (chance(0.1)) await rpc('미래 날짜 측정', m.trainer, 'SELECT public.add_member_body_measurement($1,$2::date,$3,$4) AS r', [m.id, addDays(day, 3), h, w], false, 'invalid_date');
      }
    }
  }
  // 마지막 날 다음 새벽 노쇼 처리
  const after = addDays(endDay, 1);
  setClock(after, 0, 30);
  let expectNoShow = 0;
  for (const l of lessons.values()) if (l.status === 'scheduled' && iso(l.end) < after) { l.status = 'no_show'; expectNoShow++; }
  const ns = (await q('SELECT public.data_v7_auto_no_show($1::date) AS n', [after]))[0].n;
  if (ns !== expectNoShow) { st.예상밖++; unexpected.push({ 시나리오: sn, 요청: '마지막 노쇼 처리', 기대: expectNoShow, 결과: ns }); }

  // ── 전수 검사: 테이블 사이 연결 ─────────────────────────────────────────
  const one = async (sql) => Number(Object.values((await q(sql))[0])[0]);
  const INV = [
    ['운동의 회원 = 플랜의 회원', `SELECT count(*) FROM public.workouts w JOIN public.homework h ON h.id = w.homework_id WHERE w.member_id <> h.member_id`],
    ['수업 운동의 회원 = 예약의 회원', `SELECT count(*) FROM public.workouts w JOIN public.lessons l ON l.id = w.lesson_id WHERE w.member_id <> l.member_id`],
    ['운동의 원장 = 플랜의 원장', `SELECT count(*) FROM public.workouts w JOIN public.homework h ON h.id = w.homework_id WHERE w.trainer_id <> h.trainer_id`],
    ['완료된 예약 1건 = 수업 운동 1줄', `SELECT count(*) FROM public.lessons l WHERE l.status = 'completed' AND (SELECT count(*) FROM public.workouts w WHERE w.lesson_id = l.id AND w.kind = 'class') <> 1`],
    ['수업 운동은 모두 완료된 예약에서', `SELECT count(*) FROM public.workouts w LEFT JOIN public.lessons l ON l.id = w.lesson_id WHERE w.kind = 'class' AND (l.id IS NULL OR l.status <> 'completed')`],
    ['숙제는 플랜·날짜당 1줄', `SELECT count(*) FROM (SELECT 1 FROM public.workouts WHERE kind = 'home' GROUP BY homework_id, performed_on HAVING count(*) > 1) x`],
    ['기록은 플랜 기간 안', `SELECT count(*) FROM public.workouts w JOIN public.homework h ON h.id = w.homework_id WHERE w.performed_on < (h.created_at AT TIME ZONE 'Asia/Seoul')::date OR (h.ends_on IS NOT NULL AND h.plan_state = 'ended' AND w.performed_on > h.ends_on)`],
    ['회원당 진행 중 플랜 1개 이하', `SELECT count(*) FROM (SELECT member_id FROM public.homework WHERE plan_state = 'active' GROUP BY member_id HAVING count(*) > 1) x`],
    ['지난 예약이 예정으로 남지 않음', `SELECT count(*) FROM public.lessons WHERE status = 'scheduled' AND (ends_at AT TIME ZONE 'Asia/Seoul')::date < '${after}'`],
    ['같은 원장 예약 시간 겹침 없음', `SELECT count(*) FROM public.lessons a JOIN public.lessons b ON a.trainer_id = b.trainer_id AND a.id < b.id AND a.status NOT IN ('cancelled','postponed') AND b.status NOT IN ('cancelled','postponed') AND tstzrange(a.starts_at, a.ends_at) && tstzrange(b.starts_at, b.ends_at)`],
    ['통증 7↑ 인데 pain_high 알림 없음', `SELECT count(*) FROM public.workout_items wi WHERE wi.pain_score >= 7 AND NOT EXISTS (SELECT 1 FROM public.risk_alerts r WHERE r.workout_item_id = wi.id AND r.reason = 'pain_high')`],
    ['저림인데 numbness 알림 없음', `SELECT count(*) FROM public.workout_items wi WHERE wi.numbness AND NOT EXISTS (SELECT 1 FROM public.risk_alerts r WHERE r.workout_item_id = wi.id AND r.reason = 'numbness')`],
    ['정정 표시 = 지금 값이 알림 조건에 안 맞음', `SELECT count(*) FROM public.risk_alerts r JOIN public.workout_items wi ON wi.id = r.workout_item_id
      WHERE (r.corrected_at IS NOT NULL) <> NOT ((r.reason = 'pain_high' AND COALESCE(wi.pain_score, 0) >= 7)
        OR (r.reason = 'pain_jump' AND COALESCE(wi.pain_score, 0) >= 5) OR (r.reason = 'numbness' AND wi.numbness))`],
    ['진행 중 플랜 링크 180일 이상', `SELECT count(*) FROM public.homework WHERE plan_state = 'active' AND revoked_at IS NULL AND token_expires_at < created_at + interval '180 days'`],
    ['끝난 플랜 링크는 종료일 + 7일 이내', `SELECT count(*) FROM public.homework WHERE plan_state = 'ended' AND ends_on IS NOT NULL AND token_expires_at > ((ends_on + 8)::timestamp AT TIME ZONE 'Asia/Seoul')`],
    ['알림 원장 = 운동 원장', `SELECT count(*) FROM public.risk_alerts r JOIN public.workout_items wi ON wi.id = r.workout_item_id JOIN public.workouts w ON w.id = wi.workout_id WHERE r.trainer_id <> w.trainer_id`],
    ['운동 확인 = 확인된 운동 (1:1)', `SELECT (SELECT count(*) FROM public.workouts WHERE reviewed_at IS NOT NULL) - (SELECT count(*) FROM public.workout_reviews wr JOIN public.workouts w ON w.id = wr.workout_id WHERE wr.reviewed_at = w.reviewed_at AND wr.comment IS NOT DISTINCT FROM w.trainer_comment)`],
    ['관리 종료 ⇔ resolved_on', `SELECT count(*) FROM public.member_conditions WHERE (care_state = 'ended') <> (resolved_on IS NOT NULL)`],
    ['관리 종료 뒤 평가 없음', `SELECT count(*) FROM public.member_condition_progress p JOIN public.member_conditions c ON c.id = p.condition_id WHERE c.care_ended_on IS NOT NULL AND p.assessed_on > c.care_ended_on`],
    ['관리 종료 뒤 새 플랜 대상 없음', `SELECT count(*) FROM public.plan_target_conditions t JOIN public.member_conditions c ON c.id = t.condition_id WHERE c.care_ended_on IS NOT NULL AND (t.created_at AT TIME ZONE 'Asia/Seoul')::date > c.care_ended_on`],
    ['플랜 대상 회원 = 플랜 회원 = 몸 상태 회원', `SELECT count(*) FROM public.plan_target_conditions t JOIN public.homework h ON h.id = t.homework_id JOIN public.member_conditions c ON c.id = t.condition_id WHERE h.member_id <> c.member_id OR t.member_id <> h.member_id`],
    ['몸 상태 현재 심한 정도 = 가장 최근 경과', `SELECT count(*) FROM public.member_conditions c WHERE c.severity <> (SELECT p.severity FROM public.member_condition_progress p WHERE p.condition_id = c.id ORDER BY p.assessed_on DESC LIMIT 1)`],
    ['신체 측정 회원·날짜당 1줄, 순번 빈틈 없음', `SELECT count(*) FROM (SELECT member_id FROM public.member_body_measurements GROUP BY member_id HAVING max(seq) <> count(*) OR count(*) <> count(DISTINCT measured_on)) x`],
    ['플랜 동작은 우리 센터 + 공통 라이브러리', `SELECT count(*) FROM public.homework_items hi JOIN public.homework h ON h.id = hi.homework_id JOIN public.profiles p ON p.id = h.trainer_id JOIN public.exercise_catalog e ON e.id = hi.exercise_id WHERE e.center_id IS NOT NULL AND e.center_id <> p.center_id`],
    ['복사본은 가져간 원장 센터 소유 + 원본을 가리킴', `SELECT count(*) FROM public.exercise_imports i JOIN public.exercise_catalog c ON c.id = i.copy_exercise_id JOIN public.profiles p ON p.id = i.importer_trainer_id WHERE c.center_id <> p.center_id OR c.source_exercise_id <> i.source_exercise_id`],
    ['우리 센터끼리 가져오기 없음', `SELECT count(*) FROM public.exercise_imports i JOIN public.exercise_catalog s ON s.id = i.source_exercise_id JOIN public.profiles p ON p.id = i.importer_trainer_id WHERE s.center_id = p.center_id`],
    ['포인트 합계 = 가져오기×1 + 쓰인 가져오기×2', `SELECT (SELECT COALESCE(sum(points),0) FROM public.trainer_point_ledger) - (SELECT count(*) FROM public.exercise_imports) - 2 * (SELECT count(DISTINCT i.id) FROM public.exercise_imports i WHERE EXISTS (SELECT 1 FROM public.homework_items hi WHERE hi.exercise_id = i.copy_exercise_id))`],
    ['포인트는 원작자에게만', `SELECT count(*) FROM public.trainer_point_ledger l JOIN public.exercise_imports i ON i.id = l.import_id JOIN public.exercise_catalog s ON s.id = i.source_exercise_id WHERE s.author_trainer_id <> l.trainer_id`],
    ['포인트 순번 빈틈 없음', `SELECT count(*) FROM (SELECT trainer_id FROM public.trainer_point_ledger GROUP BY trainer_id HAVING max(seq) <> count(*)) x`],
  ];
  const inv = {};
  for (const [name, sql] of INV) inv[name] = await one(sql);
  const realPts = Object.fromEntries((await q(`SELECT trainer_id, points FROM public.trainer_points`)).map((r) => [r.trainer_id, r.points]));
  inv['원장별 포인트 = 오라클'] = trainers.filter((t) => (realPts[t.id] ?? 0) !== points.get(t.id)).length;

  // ── RLS 격리: 원장마다 보이는 행 = 자기 행 ────────────────────────────────
  const OWN = {
    members: 'trainer_id = $1', homework: 'trainer_id = $1', lessons: 'trainer_id = $1', workouts: 'trainer_id = $1',
    risk_alerts: 'trainer_id = $1', member_conditions: 'trainer_id = $1', member_condition_progress: 'trainer_id = $1',
    member_body_measurements: 'trainer_id = $1', plan_target_conditions: 'trainer_id = $1', workout_reviews: 'trainer_id = $1',
    trainer_point_ledger: 'trainer_id = $1',
    workout_items: 'workout_id IN (SELECT id FROM public.workouts WHERE trainer_id = $1)',
    exercise_imports: `importer_trainer_id = $1 OR source_exercise_id IN (SELECT id FROM public.exercise_catalog WHERE author_trainer_id = $1)`,
    exercise_catalog: `status = 'published' OR share_state = 'shared' OR center_id = (SELECT center_id FROM public.profiles WHERE id = $1)`,
  };
  let leaks = 0; const leakList = [];
  for (const t of trainers) for (const [table, cond] of Object.entries(OWN)) {
    const expected = Number((await q(`SELECT count(*) n FROM public.${table} WHERE ${cond}`, [t.id]))[0].n);
    await db.query("SELECT set_config('test.actor', $1, false)", [t.id]); await db.exec('SET ROLE authenticated');
    let seen; try { seen = Number((await db.query(`SELECT count(*) n FROM public.${table}`)).rows[0].n); } catch (e) { seen = `오류: ${e.message}`; } finally { await db.exec('RESET ROLE'); }
    if (seen !== expected) { leaks++; leakList.push(`${table}: 보임 ${seen} / 자기 것 ${expected}`); }
  }
  inv['RLS: 원장에게 자기 행만 보임'] = leaks;
  let anonOpen = 0;
  await db.exec('SET ROLE anon');
  for (const table of Object.keys(OWN)) { try { await db.query(`SELECT 1 FROM public.${table} LIMIT 1`); anonOpen++; } catch { /* permission denied 가 정상 */ } }
  await db.exec('RESET ROLE');
  inv['RLS: 회원(anon)은 테이블 직접 조회 불가'] = anonOpen;

  const rows = {};
  rows['회원이 정정한 알림'] = await one(`SELECT count(*) FROM public.risk_alerts WHERE corrected_at IS NOT NULL`);
  for (const t of ['lessons', 'homework', 'homework_items', 'workouts', 'workout_items', 'workout_reviews', 'risk_alerts', 'member_conditions',
    'member_condition_progress', 'plan_target_conditions', 'member_body_measurements', 'exercise_imports', 'trainer_point_ledger']) rows[t] = await one(`SELECT count(*) FROM public.${t}`);
  rows['같은 날 수업 2줄'] = await one(`SELECT count(*) FROM (SELECT 1 FROM public.workouts WHERE kind = 'class' GROUP BY homework_id, performed_on HAVING count(*) > 1) x`);
  const attend = Object.fromEntries((await q(`SELECT status, count(*)::int n FROM public.lessons GROUP BY status`)).map((r) => [r.status, r.n]));
  const alerts = Object.fromEntries((await q(`SELECT reason, count(*)::int n FROM public.risk_alerts GROUP BY reason`)).map((r) => [r.reason, r.n]));
  await db.close();
  return { st, ev, inv, rows, attend, alerts, reasons, unexpected, leakList, 센터: nC, 원장: trainers.length, 회원: members.length, 주: weeks, endDay };
}

// ── 실행 ───────────────────────────────────────────────────────────────────
const FROM = Number(process.env.FROM || 1); const TO = Number(process.env.TO || 100);
const t0 = realNow();
const base = await buildBase();
const results = [];
let start = process.env.START || addDays(todayStr(), 21); // START: 한 시나리오를 같은 날짜로 다시 돌릴 때
for (let sn = FROM; sn <= TO; sn++) {
  let r;
  try { r = await runScenario(sn, base, start); } catch (e) { console.error(`시나리오 ${sn} 중단: ${e.message}`); process.exit(1); }
  results.push(r);
  start = addDays(r.endDay, 3);
  if (sn % 10 === 0 || sn === TO) console.log(`${sn} done ${Math.round((realNow() - t0) / 1000)}s`);
}
writeFileSync(process.env.OUT || '/tmp/data-v7-flow-sim.json', JSON.stringify(results));
const tot = (k) => results.reduce((a, r) => a + r.st[k], 0);
console.log('calls', tot('호출'), 'ok', tot('성공'), 'rejected', tot('거절'), 'unexpected', tot('예상밖'));
const inv = {}; for (const r of results) for (const [k, v] of Object.entries(r.inv)) inv[k] = (inv[k] || 0) + v;
console.log(inv);
const un = results.flatMap((r) => r.unexpected);
const byKind = {}; for (const u of un) { const k = `${u.요청} | 기대 ${u.기대} | 결과 ${u.결과}`; byKind[k] = (byKind[k] || 0) + 1; }
console.log(byKind);
console.log(results.flatMap((r) => r.leakList).slice(0, 10));
process.exit(0);
