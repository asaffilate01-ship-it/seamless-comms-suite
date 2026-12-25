import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Disposable embedded PostgreSQL only. Never reads deployment credentials.
// Rebuilds the hosted path: the 20 baseline sources, then every tracked Drizzle
// entry below `before`, with entries 0015 onwards running under the hosted default
// privileges (every right on new public tables and functions for visitors and signed-in users).
const root = new URL('../', import.meta.url);
export const text = path => readFile(new URL(path, root), 'utf8');
const baseline = ["20260723193650","20260723193737","20260816120438","20260816120554","20260816120613","20260816120622","20260915180000","20261001171000","20261001194500","20261001201500","20261001210000","20261002143000","20261002160000","20261004170000","20261008100000","20261008100500","20261008183000","20261008183500","20261023073521","20261218194500"];
export async function buildHostedPath(before, expected) {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
   CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
   CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
   SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   CREATE PUBLICATION supabase_realtime;`);
  const sources = await readdir(new URL('supabase/migrations/', root));
  for (const version of baseline) {
    const match = sources.filter(name => name.startsWith(version + '_') && name.endsWith('.sql'));
    assert.equal(match.length, 1, version);
    if (version === '20260816120554') for (const id of ['18bafcd5-3e4c-4044-bb63-10325a0b7209','e66c0525-1787-4250-be26-79f849624521','890c71b1-cf6e-4b68-a56e-dd6050372481','97319fe5-82fd-44cd-b27d-6ae314ee368b'])
      await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, 'fixture@example.invalid']);
    await db.exec(await text('supabase/migrations/' + match[0]));
  }
  const tracked = (await readdir(new URL('drizzle/migrations/', root))).filter(n => /^\d{4}_.+\.sql$/.test(n) && !n.startsWith('0000_') && n < before).sort();
  assert.equal(tracked.length, expected, 'tracked entries before ' + before);
  for (const name of tracked) {
    if (name.startsWith('0015_')) await db.exec(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
     ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
    await db.exec('begin;' + await text('drizzle/migrations/' + name) + '\ncommit;');
  }
  return db;
}
