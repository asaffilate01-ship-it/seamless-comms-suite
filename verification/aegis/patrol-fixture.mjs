// Disposable identity and catalogue only. All Aegis and Vardelyx tables, triggers,
// grants, policies and RPCs come from the repository migrations.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFile, readdir } from "node:fs/promises";
export async function createSandbox(external) {
  const db = external ?? new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
 create schema extensions;
 create extension pgcrypto with schema extensions;
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table platform_admins(user_id uuid);
 create table tenants(id uuid primary key default gen_random_uuid());
 create table product_catalogue(product_key text primary key,name text,description text,category text,deployment_mode text,status text,metadata jsonb);
 create table tenant_members(tenant_id uuid,user_id uuid,role text,primary key(tenant_id,user_id));
 create table tenant_products(tenant_id uuid,product_key text,status text,primary key(tenant_id,product_key));
 grant select on tenant_members,tenant_products to authenticated;
 `);
  const folder = new URL("../../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(folder))
    .sort()
    .filter((f) => /^\d+_(aegis_|vardelyx).*\.sql$/.test(f))) {
    await db.exec(await readFile(new URL(file, folder), "utf8"));
  }
  return db;
}
export async function prepare(external) {
  const db = await createSandbox(external);
  const [t, other, admin, user, viewer, outsider] = Array.from({ length: 6 }, () =>
    crypto.randomUUID(),
  );
  await db.query("insert into tenants values($1),($2)", [t, other]);
  for (const [id, role, tenant] of [
    [admin, "owner", t],
    [user, "agent", t],
    [viewer, "viewer", t],
    [outsider, "owner", other],
  ]) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into tenant_members values($1,$2,$3)", [tenant, id, role]);
  }
  await db.query(
    "insert into tenant_products values($1,'aegis-command','active'),($2,'aegis-command','active')",
    [t, other],
  );
  const as = (actor, sql, ...params) =>
    db.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
      return (await tx.query(sql, params)).rows;
    });
  const call = async (actor, sql, ...params) => (await as(actor, sql, ...params))[0]?.v;
  const site = await call(
    admin,
    "insert into aegis_operations(tenant_id,kind,area,title,status,request_id) values($1,'site','mobile-patrol','Synthetic site','draft',gen_random_uuid()) returning id v",
    t,
  );
  await as(admin, "update aegis_operations set status='active',revision=2 where id=$1", site);
  const op = await call(
    admin,
    "select vx_schedule($1,$2,$3,now()-interval '2 hours',now()+interval '2 hours','Mobile patrol','Other','Test patrol',gen_random_uuid(),'Test review',now()+interval '3 hours') v",
    t,
    site,
    user,
  );
  await as(admin, "update aegis_operations set status='active',revision=3 where id=$1", op);
  const attendance = (kind) =>
    as(
      user,
      "insert into aegis_field_events(tenant_id,operation_id,kind,request_id) values($1,$2,$3,gen_random_uuid())",
      t,
      op,
      kind,
    );
  await attendance("attendance_in");
  const point = (method, tag = null) =>
    call(admin, "select vx_register($1,$2,'Front gate',51,-1,50,$3,$4) v", t, site, method, tag);
  const cp = await point("GPS");
  const enrol = () => call(user, "select vx_enrol($1) v", t);
  const act = (device, action = "approve", who = admin) =>
    call(who, "select vx_device_action($1,$2,$3) v", t, device, action);
  const submit = ({ payload, mac }, who = user) =>
    call(who, "select vx_submit($1,$2) v", payload, mac);
  return {
    db,
    t,
    other,
    admin,
    user,
    viewer,
    outsider,
    as,
    call,
    site,
    op,
    attendance,
    point,
    cp,
    enrol,
    act,
    submit,
  };
}
