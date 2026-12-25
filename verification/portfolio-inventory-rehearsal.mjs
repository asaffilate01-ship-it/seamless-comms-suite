import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=new PGlite();
const sql=readFileSync('docs/factory/portfolio-inventory-candidate.sql','utf8');
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
try {
 await db.exec(`create role authenticated; create role service_role bypassrls;
 create schema auth;grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key);
 create table tenants(id uuid primary key);
 create type app_role as enum ('owner','admin','viewer');
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('fixture.uid')::uuid $$;
 create function has_tenant_role(uuid,uuid,app_role[]) returns boolean language sql stable as $$
 select $1='${id(1)}' and $2='${id(3)}' and 'owner'=any($3) $$;
 insert into tenants values ('${id(1)}'),('${id(2)}');
 insert into auth.users values ('${id(3)}'),('${id(4)}');`);
 await db.exec('begin;'+sql+'\nrollback;');
 assert.equal((await db.query("select to_regclass('portfolio_assets') as t")).rows[0].t,null);
 await db.exec('begin;'+sql+'\ncommit;');
 const insert=(tenant,row)=>db.query("insert into portfolio_assets(tenant_id,source_row,name,proposed_role,architecture_role) values($1,$2,'Fixture','tenant','tenant') returning id",[id(tenant),row]);
 const other=(await insert(2,1)).rows[0].id;
 await db.exec(`set role authenticated; set fixture.uid='${id(3)}'`);
 const own=(await insert(1,1)).rows[0].id;
 const count=async()=>Number((await db.query('select count(*) from portfolio_assets')).rows[0].count);
 assert.equal(await count(),1);
 await assert.rejects(insert(2,2),/row-level security/);
 await assert.rejects(insert(1,1),/duplicate key/);
 const record=(asset,actor)=>db.query("insert into portfolio_migration_events(tenant_id,asset_id,actor_user_id,event_type) values($1,$2,$3,'fixture')",[id(1),asset,id(actor)]);
 await record(own,3);
 await assert.rejects(record(other,3),/foreign key/);
 await assert.rejects(record(own,4),/row-level security/);
 await assert.rejects(db.exec('delete from portfolio_assets'),/permission denied/);
 await db.exec(`set fixture.uid='${id(4)}'`);
 assert.equal(await count(),0);
 await assert.rejects(insert(1,2),/row-level security/);
 console.log('PASS inventory rollback, duplicate protection, restricted reads and writes, actor and asset isolation');
} finally { await db.close() }
