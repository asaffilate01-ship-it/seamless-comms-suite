// Standalone isolated PostgreSQL test. Install @electric-sql/pglite in a disposable checkout.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { choose } from "../../src/modules/screens/rotation.ts";
const db = new PGlite();
const id = () => crypto.randomUUID(),
  tenant = id(),
  other = id(),
  admin = id(),
  editor = id(),
  second = id(),
  guest = id();
await db.exec(`create role anon;create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table creative_assets(id uuid,tenant_id uuid,uri text,asset_type text,status text,channel text);
create table tenant_members(user_id uuid,tenant_id uuid,role text);
insert into tenant_members values ('${admin}','${tenant}','owner'),('${editor}','${tenant}','agent'),('${second}','${tenant}','admin'),('${guest}','${other}','owner');`);
await db.exec(
  readFileSync(
    "supabase/migrations/20261221141000_omniqora_screens.sql",
    "utf8",
  ),
);
await db.exec(
  `create role service_role;create table tenants(id uuid primary key);insert into tenants values('${tenant}'),('${other}');create table tenant_branding(tenant_id uuid,brand_name text);insert into tenant_branding values('${tenant}','Campus');`,
);
await db.exec(
  readFileSync("supabase/migrations/20261221143600_screens_plans.sql", "utf8"),
);
const rpc = async (user, action, p = {}, t = tenant) => {
  await db.exec(`set role authenticated;set test.uid='${user}'`);
  return (
    await db.query("select oq_screens($1,$2,$3) as result", [
      t,
      action,
      JSON.stringify(p),
    ])
  ).rows[0].result;
};
const token = "a".repeat(64);
const play = async (code = null, render = null, key = token) => {
  await db.exec("set role anon");
  return (
    await db.query("select oq_player($1,$2,$3) as result", [key, code, render])
  ).rows[0].result;
};
const audience = "Reception",
  device = { label: "Entrance", audience };
await assert.rejects(rpc(guest, "read"));
await assert.rejects(rpc(editor, "register", device));
await assert.rejects(rpc(admin, "register", device));
await assert.rejects(
  db.query("select oq_screen_editor_internal($1,'read','{}')", [tenant]),
);
await db.exec(
  `reset role;insert into oq_screen_plans(tenant_id,edition,capacity,enabled,valid_until) values('${tenant}','white_label',1,true,now()+interval '1 hour')`,
);
const { code } = await rpc(admin, "register", device);
await assert.rejects(db.query("select * from oq_displays"));
await assert.rejects(rpc(admin, "register", device));
assert.deepEqual((await play(code)).items, []);
assert.equal((await play()).brand, "Campus");
await db.exec("reset role;update oq_screen_plans set enabled=false");
assert.ok((await play()).paused);
await db.exec("reset role;update oq_screen_plans set enabled=true");
assert.ok((await play(code, null, "b".repeat(64))).denied);
await assert.rejects(db.query("select * from oq_bulletins"));
const now = Date.now(),
  iso = (d) => new Date(now + d).toISOString();
const item = {
  audience,
  title: "Test",
  body: "Approved content",
  theme: "indigo",
  request: id(),
  starts: iso(-1000),
  ends: iso(60000),
};
await assert.rejects(rpc(editor, "draft", { ...item, priority: true }));
await rpc(admin, "draft", item);
assert.equal((await rpc(admin, "draft", item)).saved, false);
const { posts, devices } = await rpc(admin, "read");
assert.equal(posts.length, 1);
const post = { id: posts[0].id };
await assert.rejects(rpc(admin, "approve", post));
await assert.rejects(rpc(editor, "approve", post));
await assert.rejects(rpc(guest, "approve", post, other));
assert.deepEqual((await play()).items, []);
await rpc(second, "approve", post);
const list = await play();
assert.equal(choose(list, now, false).id, post.id);
assert.equal(choose(list, now + 60000, false), null);
const alert = { ...list.items[0], priority: true, id: id() };
assert.equal(
  choose({ ...list, items: [...list.items, alert] }, now, false).id,
  alert.id,
);
assert.equal(choose({ ...list, items: [alert] }, now, true), null);
assert.equal(choose({ ...list, generatedAt: iso(-300001) }, now, true), null);
await play(null, post.id);
assert.equal((await rpc(admin, "read")).posts[0].renders, 1);
await rpc(admin, "withdraw", post);
assert.deepEqual((await play()).items, []);
const asset = id();
const uri =
  "https://project.supabase.co/storage/v1/object/public/screens-public/" +
  tenant +
  "/poster.jpg";
await db.exec(
  `reset role; insert into creative_assets values('${asset}','${tenant}','${uri}','image','approved','screens')`,
);
await assert.rejects(
  rpc(admin, "draft", { ...item, request: id(), asset: id() }),
);
await assert.rejects(
  rpc(admin, "draft", {
    ...item,
    request: id(),
    day_start: "18:00",
    day_end: "09:00",
  }),
);
await rpc(admin, "draft", {
  ...item,
  asset,
  request: id(),
  zone: "Europe/London",
});
const mediaPost = (await rpc(admin, "read")).posts[0];
await rpc(second, "approve", { id: mediaPost.id });
assert.equal((await play()).items[0].media, uri);
await db.exec("reset role;update creative_assets set status='rejected'");
assert.deepEqual((await play()).items, []);
assert.equal((await rpc(admin, "read")).history[0].renders, 1);
await rpc(admin, "revoke", devices[0]);
assert.ok((await play()).denied);
await db.close();
console.log("Screens database, player and rotation assertions passed");
const { suggest } = await import("../../src/modules/screens/sources.ts");
for (const [product, event] of Object.entries({
  mealdeck: "order.ready",
  dishbee: "order.ready",
  epos: "order.ready",
  unipathways: "trial.reminder",
  skillfinch: "course.reminder",
  haccora: "checklist.overdue",
  eventplanr: "booking.confirmed",
  motoresq: "driver.arrived",
  quantminster: "academy.session_released",
  lessonahead: "lesson.reminder",
  "dishbee-plus": "marketplace.order.ready",
  dulcis: "collection.ready",
})) {
  assert.ok(suggest(product, event), product);
}
assert.equal(suggest("unipathways", "order.ready"), null);
assert.equal(suggest("unbound", "order.ready"), null);
assert.equal(suggest("dishbee", "__proto__"), null);
console.log("Connect suggestion contracts passed");
