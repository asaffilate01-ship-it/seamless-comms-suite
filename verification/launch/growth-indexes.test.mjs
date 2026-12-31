import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildHostedPath } from "../hosted-forward-fixture.mjs";

test("six Growth references gain leading-key indexes without changing privileges", async () => {
  const db = await buildHostedPath("0035", 34);
  try {
    for (const file of [
      "0035_whatsapp_rehearsal_storage",
      "0036_growth_prospecting",
      "0037_creative_social_review",
      "0038_growth_directories",
    ])
      await db.exec(
        readFileSync(new URL("../../drizzle/migrations/" + file + ".sql", import.meta.url), "utf8"),
      );
    const gaps = async () =>
      (
        await db.query(`select conname from pg_constraint c where contype='f'
    and conrelid in ('public.growth_searches'::regclass,'public.growth_research_log'::regclass,
    'public.creative_social_review'::regclass,'growth_listings.jobs'::regclass)
    and cardinality(conkey)=1 and not exists(select from pg_index i where i.indrelid=c.conrelid
      and i.indisvalid and i.indisready and i.indpred is null and i.indkey[0]=c.conkey[1])
    order by conname`)
      ).rows;
    const access = async () =>
      (
        await db.query(`select oid,relrowsecurity,relacl::text from pg_class
    where relkind='r' and relnamespace in ('public'::regnamespace,'growth_listings'::regnamespace) order by oid`)
      ).rows;
    const original = await gaps(),
      grants = await access();
    assert.equal(original.length, 6);
    await db.exec("begin");
    await db.exec(readFileSync(new URL("growth-indexes.sql", import.meta.url), "utf8"));
    assert.deepEqual(await gaps(), []);
    assert.deepEqual(await access(), grants);
    await db.exec("rollback");
    assert.deepEqual(await gaps(), original);
  } finally {
    await db.close();
  }
});
