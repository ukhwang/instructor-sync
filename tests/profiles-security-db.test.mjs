import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createDb, role, seedExercise, seedUsers } from './data-v2-fixture.mjs';

let db;
const trainerA = '00000000-0000-4000-8000-00000000000a';
const trainerB = '00000000-0000-4000-8000-00000000000b';
let centerA;
let centerB;
let privateExerciseB;

const guardSql = readFileSync(
  new URL('../supabase/migrations/20261224164603_profiles_security_guard.sql', import.meta.url),
  'utf8',
);
const rollbackSql = readFileSync(
  new URL('../supabase/migrations/rollback/20261224164603_profiles_security_guard.down.sql', import.meta.url),
  'utf8',
);

before(async () => {
  db = await createDb();
  await seedUsers(db, trainerA, trainerB);

  centerA = (await db.query("INSERT INTO public.centers(name) VALUES('Center A') RETURNING id")).rows[0].id;
  centerB = (await db.query("INSERT INTO public.centers(name) VALUES('Center B') RETURNING id")).rows[0].id;

  await db.query(
    `INSERT INTO public.profiles(id, email, name, is_pro, center_id)
     VALUES ($1, 'a@test.local', '원장A', false, $2),
            ($3, 'b@test.local', '원장B', false, $4)
     ON CONFLICT (id) DO UPDATE
       SET email = excluded.email, name = excluded.name, is_pro = excluded.is_pro, center_id = excluded.center_id`,
    [trainerA, centerA, trainerB, centerB],
  );

  privateExerciseB = (
    await db.query(
      `INSERT INTO public.exercise_catalog(name, status, center_id)
       VALUES('Center B private drill', 'draft', $1) RETURNING id`,
      [centerB],
    )
  ).rows[0].id;
  await seedExercise(db, { name: 'Public shared drill' });
});

after(async () => {
  await db?.close();
});

test('authenticated 강사는 is_pro 를 직접 승격할 수 없다', async () => {
  await role(db, 'authenticated', trainerA, async () => {
    await assert.rejects(
      db.query('UPDATE public.profiles SET is_pro = true WHERE id = $1', [trainerA]),
      /permission denied/,
    );
  });
  const row = (await db.query('SELECT is_pro FROM public.profiles WHERE id = $1', [trainerA])).rows[0];
  assert.equal(row.is_pro, false);
});

test('authenticated 강사는 center_id 를 타 센터로 위조해 비공개 동작을 열람할 수 없다', async () => {
  await role(db, 'authenticated', trainerA, async () => {
    await assert.rejects(
      db.query('UPDATE public.profiles SET center_id = $1 WHERE id = $2', [centerB, trainerA]),
      /permission denied/,
    );
    const leaked = (
      await db.query('SELECT id FROM public.exercise_catalog WHERE id = $1', [privateExerciseB])
    ).rows;
    assert.deepEqual(leaked, []);
  });
});

test('authenticated 강사는 profiles 행을 직접 INSERT 하거나 DELETE 할 수 없다', async () => {
  const ghostId = '00000000-0000-4000-8000-0000000000ff';
  await role(db, 'authenticated', trainerA, async () => {
    await assert.rejects(
      db.query('INSERT INTO public.profiles(id, is_pro) VALUES($1, true)', [ghostId]),
      /permission denied/,
    );
    await assert.rejects(
      db.query('DELETE FROM public.profiles WHERE id = $1', [trainerA]),
      /permission denied/,
    );
  });
});

test('authenticated 강사는 자신의 name 만 조회·수정할 수 있고 타인 행은 수정되지 않는다', async () => {
  await role(db, 'authenticated', trainerA, async () => {
    const own = (await db.query('SELECT id, name, is_pro FROM public.profiles')).rows;
    assert.equal(own.length, 1);
    assert.equal(own[0].id, trainerA);

    const updatedOwn = await db.query(
      "UPDATE public.profiles SET name = '새 이름A' WHERE id = $1 RETURNING name",
      [trainerA],
    );
    assert.deepEqual(updatedOwn.rows, [{ name: '새 이름A' }]);

    const updatedOther = await db.query(
      "UPDATE public.profiles SET name = '해킹됨' WHERE id = $1 RETURNING name",
      [trainerB],
    );
    assert.deepEqual(updatedOther.rows, []);
  });

  const nameB = (await db.query('SELECT name FROM public.profiles WHERE id = $1', [trainerB])).rows[0].name;
  assert.equal(nameB, '원장B');
});

test('롤백 SQL 과 재적용(멱등)이 정상 동작한다', async () => {
  await db.exec(rollbackSql);
  const restored = (
    await db.query(`SELECT has_column_privilege('authenticated', 'public.profiles', 'is_pro', 'UPDATE') AS ok`)
  ).rows[0].ok;
  assert.equal(restored, true);

  await db.exec(guardSql);
  await db.exec(guardSql);
  const blockedAgain = (
    await db.query(`SELECT has_column_privilege('authenticated', 'public.profiles', 'is_pro', 'UPDATE') AS ok`)
  ).rows[0].ok;
  assert.equal(blockedAgain, false);
  const nameAllowed = (
    await db.query(`SELECT has_column_privilege('authenticated', 'public.profiles', 'name', 'UPDATE') AS ok`)
  ).rows[0].ok;
  assert.equal(nameAllowed, true);
});
