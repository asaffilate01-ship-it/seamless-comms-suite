import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Rule: service dependencies and provider requirements are readable only by
// platform admins, or by members of a tenant holding that service/product.
const db=new PGlite();const migrations=new URL("../../supabase/migrations/",import.meta.url);
await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE PUBLICATION supabase_realtime;`);
for(const name of (await readdir(migrations)).filter(x=>x.endsWith(".sql")).sort()){
 const sql=await readFile(new URL(name,migrations),"utf8");
 if(name.startsWith("20260816120554"))for(const id of ["18bafcd5-3e4c-4044-bb63-10325a0b7209","e66c0525-1787-4250-be26-79f849624521","890c71b1-cf6e-4b68-a56e-dd6050372481","97319fe5-82fd-44cd-b27d-6ae314ee368b"])
  await db.query("INSERT INTO auth.users(id,email) VALUES($1,$2)",[id,"fixture@example.invalid"]);
 await db.exec(sql);
}
const admin="aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",member="bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",stranger="cccccccc-3333-4333-8333-cccccccccccc";
for(const id of [admin,member,stranger])await db.query("INSERT INTO auth.users(id,email) VALUES($1,$2)",[id,id+"@example.invalid"]);
await db.query("INSERT INTO public.platform_admins(user_id) VALUES($1)",[admin]);

const dep=(await db.query("SELECT service_key FROM public.service_dependencies ORDER BY service_key LIMIT 1")).rows[0].service_key;
const prod=(await db.query("SELECT product_key FROM public.product_provider_requirements ORDER BY product_key LIMIT 1")).rows[0].product_key;
const totalDeps=Number((await db.query("SELECT count(*) n FROM public.service_dependencies")).rows[0].n);
const totalReqs=Number((await db.query("SELECT count(*) n FROM public.product_provider_requirements")).rows[0].n);

const org=(await db.query("INSERT INTO public.organisations(name,slug) VALUES('Scope Test','scope-test') RETURNING id")).rows[0].id;
const tenant=(await db.query("INSERT INTO public.tenants(name,slug,organisation_id) VALUES('Scope Test','scope-test',$1) RETURNING id",[org])).rows[0].id;
await db.query("INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES($1,$2,'agent') ON CONFLICT DO NOTHING",[tenant,member]);
await db.query("INSERT INTO public.tenant_services(tenant_id,service_key) VALUES($1,$2)",[tenant,dep]);
await db.query("INSERT INTO public.tenant_products(tenant_id,product_key) VALUES($1,$2)",[tenant,prod]);

async function asUser(user,fn){await db.exec("BEGIN;SET LOCAL ROLE authenticated;");await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[user]);try{return await fn();}finally{await db.exec("ROLLBACK");}}
const read=u=>asUser(u,async()=>({
 deps:(await db.query("SELECT DISTINCT service_key FROM public.service_dependencies")).rows.map(r=>r.service_key),
 depCount:Number((await db.query("SELECT count(*) n FROM public.service_dependencies")).rows[0].n),
 reqs:(await db.query("SELECT DISTINCT product_key FROM public.product_provider_requirements")).rows.map(r=>r.product_key),
 reqCount:Number((await db.query("SELECT count(*) n FROM public.product_provider_requirements")).rows[0].n)}));

const s=await read(stranger);
assert.equal(s.depCount,0,"a signed-in user with no tenant reads no dependencies");
assert.equal(s.reqCount,0,"a signed-in user with no tenant reads no provider requirements");

const m=await read(member);
assert.deepEqual(m.deps,[dep],"a member reads only dependencies of their tenant's services");
assert.deepEqual(m.reqs,[prod],"a member reads only requirements of their tenant's products");

const a=await read(admin);
assert.equal(a.depCount,totalDeps,"a platform admin reads every dependency");
assert.equal(a.reqCount,totalReqs,"a platform admin reads every provider requirement");

await db.close();
console.log("Catalogue dependency and provider requirement reads are scoped to admins and holding tenants");
