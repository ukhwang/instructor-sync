// Supabase 데이터베이스 린터(splinter)를 로컬 PGlite 에서 돌려, 기준 마이그레이션 대비 새로 생긴 경고만 보여 준다.
// Supabase 기본 권한(public 새 테이블·함수에 anon·authenticated 자동 부여)을 흉내 낸 상태에서 검사한다.
//
// 사용: git clone --depth 1 https://github.com/supabase/splinter /tmp/splinter
//       SPLINTER_DIR=/tmp/splinter node scripts/db-lint/run-splinter.mjs [기준_마이그레이션_파일명]
// 기준을 생략하면 전체 마이그레이션의 결과만 출력한다. unused_index(INFO)는 빈 DB 에서 항상 나오므로 무시해도 된다.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const LINTS = join(process.env.SPLINTER_DIR ?? '', 'lints');
const baseline = process.argv[2] ?? null;

async function build(upTo) {
  const db = await PGlite.create({ extensions: { pgcrypto, btree_gist } });
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE ROLE unprivileged;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULLIF(current_setting('test.actor', true), '')::uuid $$;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated;`);
  for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql') && (!upTo || f <= upTo)).sort()) {
    await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
  }
  await db.exec(`ANALYZE; CREATE SCHEMA lint; SELECT set_config('pgrst.db_schemas', 'public', false);`);
  return db;
}

async function lint(db) {
  const out = {};
  for (const f of readdirSync(LINTS).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(LINTS, f), 'utf8');
    await db.exec(sql);
    out[f] = (await db.query(`SELECT level, detail FROM ${sql.match(/create view (lint\."[^"]+")/i)[1]}`)).rows;
  }
  return out;
}

const head = await lint(await build(null));
const base = baseline ? await lint(await build(baseline)) : {};
let total = 0;
for (const [f, rows] of Object.entries(head)) {
  const before = new Set((base[f] ?? []).map((r) => r.detail));
  const shown = rows.filter((r) => !before.has(r.detail));
  if (!shown.length) continue;
  total += shown.length;
  console.log(`\n${f} (${shown.length})`);
  for (const r of shown) console.log(`  ${r.level}  ${r.detail}`);
}
console.log(`\n${baseline ? `기준 ${baseline} 대비 새 항목` : '전체 항목'}: ${total}`);
