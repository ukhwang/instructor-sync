// 데이터 v2 테스트 공용 설정. 합성 데이터만 쓴다(실제 회원·연락처 아님).
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

export const migrations = new URL('../supabase/migrations/', import.meta.url);

export async function createDb({ upTo = null } = {}) {
  const db = await PGlite.create({ extensions: { pgcrypto, btree_gist } });
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE unprivileged;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
      $$ SELECT NULLIF(current_setting('test.actor', true), '')::uuid $$;`);
  for (const file of readdirSync(migrations).filter((f) => f.endsWith('.sql') && (upTo === null || f <= upTo)).sort()) {
    await db.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  return db;
}

export async function applyMigration(db, name) {
  await db.exec(readFileSync(new URL(name, migrations), 'utf8'));
}

export async function role(db, name, actor, work) {
  await db.query("SELECT set_config('test.actor', $1, false)", [actor ?? '']);
  await db.exec(`SET ROLE ${name}`);
  try {
    return await work();
  } finally {
    await db.exec('RESET ROLE');
  }
}

export async function seedUsers(db, ...ids) {
  for (const id of ids) await db.query('INSERT INTO auth.users(id) VALUES($1)', [id]);
}

export async function seedMember(db, { id, trainer, name = 'Synthetic', phone = '' }) {
  await db.query(`INSERT INTO public.members(id, trainer_id, name, phone, package_total, package_remaining)
    VALUES($1, $2, $3, $4, 10, 10)`, [id, trainer, name, phone]);
}

export async function seedExercise(db, {
  id = crypto.randomUUID(), name = 'Synthetic exercise', measureUnit = null,
  betterDirection = null, isAssessment = false, centerId = null,
} = {}) {
  await db.query(`INSERT INTO public.exercise_catalog
    (id, name, status, source_note, reviewed_by, reviewed_at, measure_unit, better_direction, is_assessment, center_id)
    VALUES($1, $2, 'published', 'synthetic source', 'synthetic reviewer', now(), $3, $4, $5, $6)`,
  [id, name, measureUnit, betterDirection, isAssessment, centerId]);
  return id;
}

export async function seedHomework(db, {
  trainer, member, token = `token-${crypto.randomUUID()}`, createdDaysAgo = 0,
  exercises = [], why = 'Synthetic plan',
}) {
  const hw = (await db.query(`INSERT INTO public.homework
    (trainer_id, member_id, token, token_expires_at, why, status, created_at)
    VALUES($1, $2, $3, now() + interval '14 days', $4, 'sent', now() - make_interval(days => $5))
    RETURNING id`, [trainer, member, token, why, createdDaysAgo])).rows[0].id;
  const items = [];
  for (const [index, exerciseId] of exercises.entries()) {
    items.push((await db.query(`INSERT INTO public.homework_items
      (homework_id, order_index, name, target_sets, target_reps, effort_kind, reps, exercise_id, frequency_kind)
      VALUES($1, $2, $3, 3, '10회', 'reps', 10, $4, 'daily') RETURNING id`,
    [hw, index + 1, `Synthetic ${index + 1}`, exerciseId])).rows[0].id);
  }
  return { hw, items, token };
}

export async function seedLesson(db, {
  trainer, member, startsAt = '2026-12-10T10:00:00+09:00', status = 'scheduled',
}) {
  return (await db.query(`INSERT INTO public.lessons(trainer_id, member_id, series_id, starts_at, ends_at, status, completed_at)
    VALUES($1, $2, gen_random_uuid(), $3::timestamptz, $3::timestamptz + interval '50 minutes', $4,
            CASE WHEN $4 = 'completed' THEN now() END)
    RETURNING id`, [trainer, member, startsAt, status])).rows[0].id;
}
