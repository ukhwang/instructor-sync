#!/usr/bin/env node
// free-exercise-db(yuhonas, The Unlicense) → exercise_catalog 초안 시드 생성기.
//
// 사용법 (프로젝트 루트에서):
//   node scripts/free-exercise-db/build.mjs                 # 커밋된 원본 부분집합으로 산출물 재생성
//   node scripts/free-exercise-db/build.mjs --check         # 산출물이 최신인지만 확인(파일 안 씀)
//   node scripts/free-exercise-db/build.mjs --source <exercises.json>
//       # 업스트림 dist/exercises.json 을 새로 받았을 때. 선별된 id 만 이미지 필드 없이
//       # data/free-exercise-db/source-subset.json 으로 다시 저장한 뒤 산출물을 만든다.
//
// 이 스크립트는 파일만 쓴다. DB 에 접속하거나 게시(published)하는 기능은 없다.
// 같은 입력이면 항상 같은 출력이 나오도록 정렬·표 기반 규칙만 쓴다(시간·난수 없음).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const at = (p) => path.join(ROOT, p);

export const PATHS = {
  curation: 'data/free-exercise-db/curation.ko.json',
  subset: 'data/free-exercise-db/source-subset.json',
  ts: 'lib/exercises/free-exercise-db.ts',
  reviewJson: 'data/free-exercise-db/review.json',
  reviewCsv: 'data/free-exercise-db/review.csv',
  seedSql: 'supabase/migrations/20261221010000_free_exercise_db_seed.sql',
  seedExercises: 'lib/seed-exercises.ts',
  rehabDb: 'lib/exercises/rehab-db.ts',
  masterDb: 'lib/exercises/master-db.ts',
};

export const UPSTREAM = {
  repo: 'yuhonas/free-exercise-db',
  url: 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json',
  license: 'The Unlicense',
};

// ── 표 1. 템포 3티어 (seconds_per_rep) ───────────────────────────────────────
export const TEMPO_TIERS = {
  slow: { seconds_per_rep: 5, tag: '템포:느리게', label: '교정·코어·느린 통제형/스트레칭' },
  normal: { seconds_per_rep: 3, tag: '템포:보통', label: '일반 근력형' },
  fast: { seconds_per_rep: 1.5, tag: '템포:빠르게', label: '빠른 유산소/반복형' },
};

// 느린 통제가 핵심인 교정·코어 동작(원본 분류가 strength 여도 5초).
export const CONTROL_SLOW_IDS = new Set([
  'Dead_Bug', 'Butt_Lift_Bridge', 'Single_Leg_Glute_Bridge', 'Physioball_Hip_Bridge', 'Pelvic_Tilt_Into_Bridge',
  'Bent-Knee_Hip_Raise', 'Reverse_Crunch', 'Glute_Kickback', 'Superman', 'Ball_Leg_Curl',
  'External_Rotation_with_Band', 'Internal_Rotation_with_Band', 'Hip_Extension_with_Bands', 'Hip_Flexion_with_Band',
  'Band_Hip_Adductions', 'Standing_Pelvic_Tilt', 'Kettlebell_One-Legged_Deadlift',
]);

// 위에서부터 처음 맞는 규칙이 티어를 정한다. 이 표가 곧 분류 기준이다.
export const TEMPO_RULES = [
  { rule: 'curation.tier', why: '큐레이션 파일에서 직접 지정', match: (_s, c) => c.tier ?? null },
  { rule: 'hold', why: '정적 유지(hold) 동작', match: (_s, c) => (c.kind === 'hold' ? 'slow' : null) },
  { rule: 'stretching', why: '스트레칭·폼롤러', match: (s) => (s.category === 'stretching' ? 'slow' : null) },
  { rule: 'cardio/plyometrics', why: '유산소·점프', match: (s) => (s.category === 'cardio' || s.category === 'plyometrics' ? 'fast' : null) },
  { rule: 'force=static', why: '원본 force 가 static', match: (s) => (s.force === 'static' ? 'slow' : null) },
  { rule: 'control-list', why: '교정·코어 통제형 목록', match: (s) => (CONTROL_SLOW_IDS.has(s.id) ? 'slow' : null) },
  { rule: 'default', why: '그 밖의 근력 동작', match: () => 'normal' },
];

export function tempoFor(source, cur) {
  for (const r of TEMPO_RULES) {
    const tier = r.match(source, cur);
    if (tier) return { tier, rule: r.rule };
  }
  throw new Error('unreachable');
}

// ── 표 2. 근육·부위 ──────────────────────────────────────────────────────────
export const MUSCLES = {
  abdominals: { ko: '복근', regions: ['코어'], category: '코어/척추', bodyPart: 'trunk' },
  'lower back': { ko: '척추기립근', regions: ['허리', '코어'], category: '코어/척추', bodyPart: 'lower_back' },
  glutes: { ko: '둔근', regions: ['엉덩이', '고관절'], category: '고관절/둔근', bodyPart: 'hip' },
  abductors: { ko: '외전근', regions: ['고관절'], category: '고관절/둔근', bodyPart: 'hip' },
  adductors: { ko: '내전근', regions: ['고관절'], category: '고관절/둔근', bodyPart: 'hip' },
  quadriceps: { ko: '대퇴사두근', regions: ['허벅지', '무릎'], category: '무릎/하체', bodyPart: 'knee' },
  hamstrings: { ko: '햄스트링', regions: ['허벅지'], category: '무릎/하체', bodyPart: 'knee' },
  calves: { ko: '종아리', regions: ['종아리', '발목'], category: '발목/하체', bodyPart: 'ankle' },
  shoulders: { ko: '삼각근', regions: ['어깨'], category: '흉추/어깨', bodyPart: 'shoulder' },
  'middle back': { ko: '등 중부', regions: ['등'], category: '흉추/어깨', bodyPart: 'upper_back' },
  lats: { ko: '광배근', regions: ['등'], category: '흉추/어깨', bodyPart: 'upper_back' },
  traps: { ko: '승모근', regions: ['어깨'], category: '흉추/어깨', bodyPart: 'upper_back' },
  neck: { ko: '목', regions: ['목'], category: '목/상체', bodyPart: 'neck' },
  chest: { ko: '가슴', regions: ['가슴'], category: '가슴/팔', bodyPart: 'upper' },
  triceps: { ko: '삼두근', regions: ['팔'], category: '가슴/팔', bodyPart: 'elbow' },
  biceps: { ko: '이두근', regions: ['팔'], category: '가슴/팔', bodyPart: 'elbow' },
  forearms: { ko: '전완근', regions: ['손목'], category: '가슴/팔', bodyPart: 'wrist' },
};
const MUSCLE_KEYS = Object.keys(MUSCLES);

// ── 표 3. 장비·난이도·분류·힘·관절 ───────────────────────────────────────────
export const EQUIPMENT = {
  'body only': '맨몸', bands: '밴드', 'foam roll': '폼롤러', 'exercise ball': '짐볼', dumbbell: '덤벨', kettlebells: '케틀벨',
};
export const LEVEL = { beginner: '초급', intermediate: '중급', expert: '고급' };
export const KIND = { strength: '근력', stretching: '스트레칭', cardio: '유산소', plyometrics: '점프' };
export const FORCE = { push: '힘:밀기', pull: '힘:당기기', static: '힘:버티기' };
export const MECHANIC = { compound: '관절:복합', isolation: '관절:단일' };
export const EXTRA_EQUIPMENT = ['벤치', '의자', '벽', '기둥', '매트'];
export const BODY_PART_ROLE = { foam: 'release', stretching: 'mobility', default: 'strengthen' };

// ── 입력 스키마 ──────────────────────────────────────────────────────────────
const muscle = z.enum(MUSCLE_KEYS);
export const SourceRecord = z.object({
  id: z.string().regex(/^[A-Za-z0-9_\-]+$/),
  name: z.string().min(1).max(120),
  force: z.enum(['push', 'pull', 'static']).nullable(),
  level: z.enum(['beginner', 'intermediate', 'expert']),
  mechanic: z.enum(['compound', 'isolation']).nullable(),
  equipment: z.string().nullable(),
  primaryMuscles: z.array(muscle).min(1),
  secondaryMuscles: z.array(muscle),
  instructions: z.array(z.string()),
  category: z.string(),
}).passthrough();

const sentence = z.string().min(8).max(70).regex(/다\.$/, '큐는 "~다." 로 끝나는 한 문장이어야 합니다').refine((s) => !/\.\s/.test(s), '큐는 한 문장이어야 합니다');
export const CurationEntry = z.object({
  ko: z.string().trim().min(1).max(120),
  aka: z.array(z.string().trim().min(1).max(60)).min(1),
  cue: sentence,
  kind: z.enum(['reps', 'hold']),
  n: z.number().int().positive(),
  side: z.boolean().optional(),
  tier: z.enum(['slow', 'normal', 'fast']).optional(),
  cat: z.string().regex(/^[^/]+\/[^/]+$/).optional(),
  eq: z.array(z.enum(EXTRA_EQUIPMENT)).optional(),
  seed: z.string().regex(/^seed-\d+$/).optional(),
  rehab: z.string().regex(/^rehab-[a-z0-9-]+$/).optional(),
  master: z.string().regex(/^ex-\d{4}$/).optional(),
}).strict().superRefine((c, ctx) => {
  if (c.kind === 'reps' && c.n > 50) ctx.addIssue({ code: 'custom', message: '반복 수는 50 이하' });
  if (c.kind === 'hold' && c.n > 300) ctx.addIssue({ code: 'custom', message: '유지 시간은 300초 이하' });
});

// ── 기존 데이터에서 병합 대상 읽기 (TS 를 실행하지 않고 텍스트로 읽는다) ─────────
function readSeedNames(text) {
  const body = text.slice(text.indexOf('SEED_BASE'), text.indexOf('export const SEED_EXERCISES'));
  return [...body.matchAll(/^\s+name: '([^']+)',$/gm)].map((m) => m[1]);
}
function readSeedCues(text) {
  const body = text.slice(text.indexOf('SEED_BASE'), text.indexOf('export const SEED_EXERCISES'));
  return [...body.matchAll(/^\s+default_cue: '([^']+)',$/gm)].map((m) => m[1]);
}
function readRehabIds(text) { return new Set([...text.matchAll(/id: "(rehab-[a-z0-9-]+)"/g)].map((m) => m[1])); }
function readMasterNames(text) {
  return new Map([...text.matchAll(/^\s+\["(ex-\d{4})","([^"]+)","([^"]+)"/gm)].map((m) => [m[1], { ko: m[2], en: m[3] }]));
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const uniq = (xs) => [...new Set(xs)];

export function loadInputs({ sourcePath = null } = {}) {
  const rawCur = JSON.parse(readFileSync(at(PATHS.curation), 'utf8'));
  delete rawCur._readme;
  const curation = Object.fromEntries(Object.entries(rawCur).map(([id, v]) => [id, CurationEntry.parse(v)]));
  let subset;
  if (sourcePath) {
    const buf = readFileSync(sourcePath);
    const all = JSON.parse(buf.toString('utf8'));
    if (!Array.isArray(all)) throw new Error('원본은 배열이어야 합니다');
    const byId = new Map(all.map((r) => [r.id, r]));
    const records = Object.keys(curation).sort().map((id) => {
      const r = byId.get(id);
      if (!r) throw new Error(`원본에 없는 id: ${id}`);
      // 이미지 경로는 저작권 분리 이슈로 가져오지 않는다.
      const rest = { ...SourceRecord.parse(r) };
      delete rest.images;
      return rest;
    });
    subset = { upstream: { ...UPSTREAM, sha256: sha256(buf), total_records: all.length }, records };
  } else {
    subset = JSON.parse(readFileSync(at(PATHS.subset), 'utf8'));
  }
  const records = subset.records.map((r) => SourceRecord.parse(r));
  return { curation, subset: { ...subset, records } };
}

export function buildRows({ curation, subset }) {
  const seedText = readFileSync(at(PATHS.seedExercises), 'utf8');
  const seedNames = readSeedNames(seedText);
  const seedCues = readSeedCues(seedText);
  const rehabIds = readRehabIds(readFileSync(at(PATHS.rehabDb), 'utf8'));
  const master = readMasterNames(readFileSync(at(PATHS.masterDb), 'utf8'));
  const byId = new Map(subset.records.map((r) => [r.id, r]));
  const errors = [];

  const rows = Object.keys(curation).sort().map((id) => {
    const c = curation[id];
    const s = byId.get(id);
    if (!s) { errors.push(`${id}: 원본 부분집합에 없음`); return null; }
    const eqKo = EQUIPMENT[s.equipment ?? 'body only'];
    if (!eqKo) errors.push(`${id}: 대상 밖 장비 ${s.equipment}`);
    let seedIndex = null;
    if (c.seed) {
      seedIndex = Number(c.seed.slice(5)) - 1;
      if (seedNames[seedIndex] !== c.ko) errors.push(`${id}: ${c.seed} 이름(${seedNames[seedIndex]})과 ko 가 다름`);
      if (seedCues[seedIndex] !== c.cue) errors.push(`${id}: ${c.seed} 큐와 다름`);
    } else if (seedNames.includes(c.ko)) errors.push(`${id}: 기본 운동 이름과 겹침(${c.ko}) — seed 로 병합 표시 필요`);
    if (c.rehab && !rehabIds.has(c.rehab)) errors.push(`${id}: 없는 재활 id ${c.rehab}`);
    if (c.master && !master.has(c.master)) errors.push(`${id}: 없는 master id ${c.master}`);

    const { tier, rule } = tempoFor(s, c);
    const primary = s.primaryMuscles;
    const secondary = s.secondaryMuscles.filter((m) => !primary.includes(m));
    const isFoam = s.equipment === 'foam roll';
    const kindTag = isFoam ? '폼롤러 이완' : KIND[s.category];
    if (!kindTag) errors.push(`${id}: 대상 밖 분류 ${s.category}`);
    const category = c.cat ?? (s.category === 'cardio' || s.category === 'plyometrics' ? '전신/유산소' : MUSCLES[primary[0]].category);
    const tags = uniq([
      ...primary.map((m) => `주동근:${MUSCLES[m].ko}`),
      ...secondary.map((m) => `협동근:${MUSCLES[m].ko}`),
      ...primary.flatMap((m) => MUSCLES[m].regions),
      LEVEL[s.level],
      kindTag,
      ...(s.force ? [FORCE[s.force]] : []),
      ...(s.mechanic ? [MECHANIC[s.mechanic]] : []),
      TEMPO_TIERS[tier].tag,
    ]);
    const masterHit = c.master ? master.get(c.master) : null;
    const aliases = uniq([s.name, ...c.aka, ...(masterHit ? [masterHit.ko] : [])].filter((a) => a !== c.ko));
    const role = isFoam ? BODY_PART_ROLE.foam : s.category === 'stretching' ? BODY_PART_ROLE.stretching : BODY_PART_ROLE.default;
    const bodyParts = uniq(primary.map((m) => MUSCLES[m].bodyPart)).sort();
    const perSide = Boolean(c.side);
    const amount = `${c.n}${c.kind === 'hold' ? '초' : '회'}${perSide ? ' (각)' : ''}`;
    return {
      exercise_id: `fedb-${id}`,
      source_id: id,
      name: c.ko,
      aliases,
      category,
      tags,
      equipment: uniq([eqKo, ...(c.eq ?? [])]),
      default_cue: c.cue,
      default_sets: 3,
      default_reps: amount,
      default_effort_kind: c.kind,
      default_rep_count: c.kind === 'reps' ? c.n : null,
      default_hold_seconds: c.kind === 'hold' ? c.n : null,
      default_seconds_per_rep: TEMPO_TIERS[tier].seconds_per_rep,
      default_rest_seconds: 20,
      default_per_side: perSide,
      tempo_tier: tier,
      tempo_rule: rule,
      level: s.level,
      body_parts: bodyParts.map((b) => ({ body_part_id: b, role })),
      content_version: c.seed ? 2 : 1,
      source_note: `free-exercise-db:${id} (Unlicense)`,
      media_url: null,
      media_alt: null,
      status: 'draft',
      merged_with: { seed: c.seed ?? null, rehab: c.rehab ?? null, master: c.master ?? null },
      source_name: s.name,
      source_equipment: s.equipment,
      primary_muscles: primary,
      secondary_muscles: secondary,
    };
  }).filter(Boolean);

  const names = new Map();
  for (const r of rows) {
    const key = `${r.name}#${r.content_version}`;
    if (names.has(key)) errors.push(`이름 중복: ${r.name} (${names.get(key)}, ${r.source_id})`);
    names.set(key, r.source_id);
  }
  if (errors.length) throw new Error(`검증 실패 ${errors.length}건:\n- ${errors.join('\n- ')}`);
  return rows;
}

// ── 산출물 ───────────────────────────────────────────────────────────────────
const HEADER = '// 자동 생성 파일 — 직접 수정하지 마세요. 원본: scripts/free-exercise-db/build.mjs\n';

function renderTs(rows) {
  const recs = rows.map((r) => ({
    exercise_id: r.exercise_id, name: r.name, aliases: r.aliases, category: r.category, tags: r.tags, equipment: r.equipment,
    default_cue: r.default_cue, default_sets: r.default_sets, default_reps: r.default_reps, default_effort_kind: r.default_effort_kind,
    default_rep_count: r.default_rep_count, default_hold_seconds: r.default_hold_seconds, default_seconds_per_rep: r.default_seconds_per_rep,
    default_rest_seconds: r.default_rest_seconds, default_per_side: r.default_per_side, content_version: r.content_version,
    source_note: r.source_note, media_url: null, media_alt: null, source: 'seed', status: 'draft',
  }));
  const meta = rows.map((r) => ({ exercise_id: r.exercise_id, source_id: r.source_id, tempo_tier: r.tempo_tier, body_parts: r.body_parts, merged_with: r.merged_with }));
  return `${HEADER}// free-exercise-db(${UPSTREAM.repo}, ${UPSTREAM.license})에서 고른 재활·교정용 동작 초안.
// 모두 status 'draft' 라서 catalog 검색(published 만)에는 나오지 않는다. 이미지는 쓰지 않는다(media_url null).
import type { ExerciseRecord } from './types';

export type TempoTier = 'slow' | 'normal' | 'fast';

export interface FreeExerciseDbMeta {
  exercise_id: string;
  source_id: string;
  tempo_tier: TempoTier;
  body_parts: { body_part_id: string; role: 'strengthen' | 'release' | 'mobility' }[];
  merged_with: { seed: string | null; rehab: string | null; master: string | null };
}

export const TEMPO_TIER_SECONDS: Record<TempoTier, number> = ${JSON.stringify(Object.fromEntries(Object.entries(TEMPO_TIERS).map(([k, v]) => [k, v.seconds_per_rep])))};

export const FREE_EXERCISE_DB_DRAFTS: ExerciseRecord[] = ${JSON.stringify(recs, null, 2)};

export const FREE_EXERCISE_DB_META: FreeExerciseDbMeta[] = ${JSON.stringify(meta, null, 2)};
`;
}

function renderReviewJson(rows, subset) {
  const count = (f) => rows.reduce((acc, r) => { const k = f(r); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  return `${JSON.stringify({
    upstream: subset.upstream,
    generated_by: 'scripts/free-exercise-db/build.mjs',
    status_note: '모두 draft. 검수 후 별도로 reviewed_by·reviewed_at 을 넣고 published 로 바꿔야 서비스에 보인다.',
    totals: {
      selected: rows.length,
      by_equipment: count((r) => r.equipment[0]),
      by_tempo_tier: count((r) => r.tempo_tier),
      by_effort_kind: count((r) => r.default_effort_kind),
      merged_with_seed: rows.filter((r) => r.merged_with.seed).length,
      merged_with_rehab: rows.filter((r) => r.merged_with.rehab).length,
      matched_master: rows.filter((r) => r.merged_with.master).length,
    },
    rows: rows.map((r) => ({
      source_id: r.source_id, source_name: r.source_name, name: r.name, aliases: r.aliases, category: r.category,
      equipment: r.equipment, default_reps: r.default_reps, effort_kind: r.default_effort_kind,
      seconds_per_rep: r.default_seconds_per_rep, tempo_tier: r.tempo_tier, tempo_rule: r.tempo_rule,
      level: r.level, tags: r.tags, body_parts: r.body_parts, default_cue: r.default_cue,
      content_version: r.content_version, merged_with: r.merged_with, source_note: r.source_note, review_status: '검수 전',
    })),
  }, null, 2)}\n`;
}

function csvCell(v) {
  const s = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function renderCsv(rows) {
  const cols = ['source_id', 'source_name', 'name', 'aliases', 'category', 'equipment', 'default_reps', 'effort_kind', 'seconds_per_rep',
    'tempo_tier', 'tempo_rule', 'level', 'tags', 'body_parts', 'default_cue', 'content_version', 'merged_seed', 'merged_rehab', 'matched_master', 'review_status', 'reviewer_note'];
  const lines = rows.map((r) => [r.source_id, r.source_name, r.name, r.aliases, r.category, r.equipment, r.default_reps, r.default_effort_kind,
    r.default_seconds_per_rep, r.tempo_tier, r.tempo_rule, r.level, r.tags, r.body_parts.map((b) => `${b.body_part_id}:${b.role}`), r.default_cue,
    r.content_version, r.merged_with.seed, r.merged_with.rehab, r.merged_with.master, '검수 전', ''].map(csvCell).join(','));
  return `\uFEFF${[cols.join(','), ...lines].join('\r\n')}\r\n`;
}

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arr = (xs) => (xs.length ? `ARRAY[${xs.map(lit).join(', ')}]::text[]` : `'{}'::text[]`);
const num = (v) => (v === null ? 'NULL' : String(v));

function renderSql(rows, subset) {
  const values = rows.map((r) => `  (${[lit(r.name), arr(r.aliases), lit(r.category), arr(r.tags), arr(r.equipment), lit(r.default_cue),
    lit(r.default_effort_kind), num(r.default_rep_count), num(r.default_hold_seconds), num(r.default_seconds_per_rep), 'NULL', 'NULL',
    lit(r.source_note), r.content_version, `'draft'`].join(', ')})`);
  const parts = rows.flatMap((r) => r.body_parts.map((b) => `  (${lit(r.source_note)}, ${r.content_version}, ${lit(b.body_part_id)}, ${lit(b.role)})`));
  return `-- 자동 생성 파일 — 직접 수정하지 마세요. 원본: scripts/free-exercise-db/build.mjs
-- free-exercise-db(${UPSTREAM.repo}) 원본 sha256 ${subset.upstream.sha256} (${subset.upstream.total_records}개 중 ${rows.length}개 선별)
-- 라이선스: ${UPSTREAM.license}. 텍스트·메타데이터만 쓰고 이미지는 쓰지 않는다(media_url NULL).
-- 모두 draft 로 넣는다. center_id 가 없는 draft 는 앱 사용자에게 보이지 않고, 게시는 별도 검수 후 한다.
-- 재실행해도 같은 (name, content_version) 은 건너뛴다. 기본 운동과 같은 동작은 content_version 2 초안으로 넣는다.
-- 되돌리기: supabase/migrations/rollback/20261221010000_free_exercise_db_seed.down.sql
INSERT INTO public.exercise_catalog
  (name, aliases, category, tags, equipment, default_cue, default_effort_kind, default_rep_count, default_hold_seconds,
   default_seconds_per_rep, media_url, media_alt, source_note, content_version, status)
VALUES
${values.join(',\n')}
ON CONFLICT (name, content_version) DO NOTHING;

INSERT INTO public.exercise_body_parts (exercise_id, body_part_id, role)
SELECT ec.id, v.body_part_id, v.role
FROM (VALUES
${parts.join(',\n')}
) AS v(source_note, content_version, body_part_id, role)
JOIN public.exercise_catalog ec
  ON ec.source_note = v.source_note AND ec.content_version = v.content_version AND ec.status = 'draft'
ON CONFLICT (exercise_id, body_part_id) DO NOTHING;
`;
}

export function renderAll(inputs) {
  const rows = buildRows(inputs);
  return {
    rows,
    files: {
      [PATHS.ts]: renderTs(rows),
      [PATHS.reviewJson]: renderReviewJson(rows, inputs.subset),
      [PATHS.reviewCsv]: renderCsv(rows),
      [PATHS.seedSql]: renderSql(rows, inputs.subset),
    },
  };
}

function main(argv) {
  const check = argv.includes('--check');
  const si = argv.indexOf('--source');
  const sourcePath = si >= 0 ? argv[si + 1] : null;
  if (si >= 0 && !sourcePath) throw new Error('--source 뒤에 파일 경로가 필요합니다');
  const inputs = loadInputs({ sourcePath });
  const { rows, files } = renderAll(inputs);
  if (sourcePath) files[PATHS.subset] = `${JSON.stringify(inputs.subset, null, 2)}\n`;
  const stale = [];
  for (const [rel, content] of Object.entries(files)) {
    let current = null;
    try { current = readFileSync(at(rel), 'utf8'); } catch { /* 새 파일 */ }
    if (current === content) continue;
    stale.push(rel);
    if (!check) writeFileSync(at(rel), content);
  }
  const tiers = rows.reduce((a, r) => ({ ...a, [r.tempo_tier]: (a[r.tempo_tier] ?? 0) + 1 }), {});
  console.log(`선별 ${rows.length}개, 티어 ${JSON.stringify(tiers)}`);
  if (check && stale.length) {
    console.error(`최신이 아닌 산출물: ${stale.join(', ')}\n→ node scripts/free-exercise-db/build.mjs 로 다시 만드세요.`);
    process.exitCode = 1;
  } else {
    console.log(check ? '산출물 최신 상태 확인' : `갱신 ${stale.length}개: ${stale.join(', ') || '(변경 없음)'}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
