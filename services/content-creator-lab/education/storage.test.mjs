import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create role service_role;create table public.tenants(id uuid primary key,slug text,status text);create table public.tenant_products(tenant_id uuid,product_key text,status text,primary key(tenant_id,product_key));",
);
await db.exec(
  readFileSync(new URL("./001_course_studio.sql", import.meta.url), "utf8"),
);
const [tenant, space, other, owner, reviewer, receiver, id] = Array.from(
  { length: 7 },
  () => uuid(),
);
await db.exec(`insert into tenants values('${tenant}','synthetic','active');insert into public.tenant_products values('${tenant}','skillfinch','active'),('${tenant}','unipathways','active');insert into course_studio.spaces values ('${space}','${tenant}','skillfinch','skillfinch',true),('${other}','${tenant}','unipathway','unipathways',true);
insert into course_studio.members values ('${space}','${owner}','author'),('${space}','${reviewer}','reviewer'),('${space}','${receiver}','connector');`);
const call = async (actor, action, data = {}, scope = space) =>
  (
    await db.query("select public.omni_course_v1($1,$2,$3,$4) as r", [
      scope,
      actor,
      action,
      JSON.stringify({ institution: "skillfinch", ...data }),
    ])
  ).rows[0].r;
const input = {
  id,
  revision: 0,
  draft: { code: "skillfinch-01", title: "Synthetic", notes: "private" },
  learner: { title: "Synthetic" },
};
await db.exec("set role authenticated");
await assert.rejects(call(owner, "save", input));
await db.exec("set role service_role");
await assert.rejects(call(owner, "save", input, other));
assert.equal((await call(owner, "save", input)).revision, 1);
await assert.rejects(call(owner, "save", input));
assert.equal((await call(owner, "list")).length, 1);
const one = { id, revision: 1 };
await assert.rejects(call(owner, "approve", one));
await assert.rejects(call(receiver, "read", one));
assert.deepEqual(await call(receiver, "pending"), []);
const event = (await call(reviewer, "approve", one)).id;
assert.equal((await call(reviewer, "approve", one)).id, event);
assert.deepEqual((await call(receiver, "pending"))[0].content, input.learner);
await call(receiver, "ack", { event });
await call(receiver, "ack", { event });
assert.deepEqual(await call(receiver, "pending"), []);
await db.exec(
  `reset role;update tenants set status='disabled';set role service_role`,
);
await assert.rejects(call(owner, "list"));
await db.close();
console.log("Storage and release tests passed");
