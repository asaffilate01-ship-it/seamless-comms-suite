// Local PostgreSQL harness. No live credentials, outbound requests or public routes.
import {PGlite} from "@electric-sql/pglite";
import {reader,roleDDL,viewDDL,readViews} from "./sync.mjs";
import {randomUUID} from "node:crypto";
import {institutions} from "../education/connector.mjs";
import {rehearsalStaff} from "./operations.mjs";
import {pathwaysFor} from "../curriculum/pilots.mjs";
import {pathToFileURL} from "node:url";
import {writeFileSync,renameSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {delivery,httpService} from "./private-service.mjs";
import {once} from "node:events";
const uid=randomUUID;

export function localConfig(org,root){
 if(!institutions.includes(org))throw Error("Unknown institution");
 const id=uid(),staff=Object.fromEntries(Object.keys(rehearsalStaff).map(role=>[role,uid()]));
 const tenant=uid(),origin="https://"+org+".invalid",service="https://desk-"+org+".invalid";
 const plan=["skillfinch","unipathway"].includes(org)?"accounts":pathwaysFor(org)[0].id;
 return {org,tenant,origin,service,studioTenant:uid(),path:join(root,org+".sqlite"),auth:"https://identity.invalid",
 publicKey:"local-only",requireRelease:true,
 runs:{[id]:{staff,registration:uid(),plan,market:org==="unipathway"?"PK":org==="traindirekt"?"DE":"UK",
 exchange:{course:uid(),revision:1}}},
 sync:{mode:"views",studio:reader(org,id,"studio").name,receiver:reader(org,id,"receiver").name,
 bindings:[{org,tenant,origin,service,expires:new Date(Date.now()+86400000).toISOString()}]}};
}

export async function cluster(){
 const db=new PGlite();
 await db.exec("revoke create on schema public from public;revoke temporary on database postgres from public");
 async function attach(c){
  const [id]=Object.keys(c.runs),r=c.runs[id],org=c.org;
  const active=new Map(["studio","receiver"].map(side=>{const a=reader(org,id,side);return [a.name,a.sql]}));
  const schema="private_"+org;
  const isolated=s=>s.replace(/\b(?:course_studio|public|auth|oq_inbox|oq_aviation_inbox)\./g,schema+".");
  const setup=`create schema ${schema};
  revoke all on schema ${schema} from public;
  create table ${schema}.tenants(id uuid,slug text,status text);
  create table ${schema}.tenant_products(tenant_id uuid,product_key text,status text);
  create table ${schema}.spaces(id uuid,tenant_id uuid,institution text,enabled boolean,product_key text);
  create table ${schema}.revisions(space uuid,course uuid,revision int,author uuid,staff jsonb);
  create view ${schema}.interop_ready as select space,course,revision from ${schema}.revisions;
  create view ${schema}.academic_clearance as select space,course,revision from ${schema}.revisions;
  create table ${schema}.releases(space uuid,course uuid,revision int,event_id uuid,reviewer uuid);
  create table ${schema}.receipts(event_id uuid,recipient uuid);
  create table ${schema}.members(space uuid,permission text,subject uuid);
  create table ${schema}.delivery(space uuid,subject uuid,enabled boolean);
  create table ${schema}.users(id uuid,raw_app_meta_data jsonb,deleted_at timestamptz,banned_until timestamptz);
  create table ${schema}.mfa_factors(user_id uuid,status text);
  create table ${schema}.drafts(institution text,course uuid,revision int,event_id uuid,state text,payload jsonb);
  create table ${schema}.binding(institution text,enabled boolean);
  create table ${schema}.identity_review(old_event uuid,source_course uuid,source_revision int,tenant uuid,decision uuid,withdrawn_at timestamptz,approved_at timestamptz,fingerprint text);
  insert into ${schema}.tenants values('${c.studioTenant}','itech-education','active');
  insert into ${schema}.tenant_products values('${c.studioTenant}','omniqora','active');
  insert into ${schema}.spaces values('${id}','${c.studioTenant}','${org}',true,'omniqora');
  insert into ${schema}.binding values('${org}',true);`;
  const views=["studio","receiver"].map(side=>roleDDL(org,id,side)+isolated(viewDDL(c,id,side))).join("\n");
  await db.exec(setup+views);
  const read=async(name,sql)=>{
   if(!active.has(name)||active.get(name)!==sql)throw Error("Unbound approval query");
   return db.transaction(async tx=>{
    await tx.exec("set transaction read only;set local role "+name);
    const result=await tx.query(sql);
    if(result.rows.length!==1)throw Error("Missing report");
    return result.rows[0].evidence;
   });
  };
  return {id,read,schema};
 }
 return {db,attach,close:()=>db.close()};
}

export async function startLocal(){
 if(process.env.RENDER==="true"||process.env.EDU_BIND_ALL==="true")throw Error("Loopback only");
 const root=mkdtempSync(join(tmpdir(),"education-readers-"));
 const pool=await cluster(),targets=[];
 let timer,reading,cycles=0;
 const stop=async()=>{
  clearInterval(timer);
  await reading;
  await Promise.all(targets.map(({server})=>new Promise(resolve=>server.close(resolve))));
  await pool.close();
  rmSync(root,{recursive:true,force:true});
 };
 async function scan(){
  const records=[];
  for(const {config,server,id,read} of targets){
   let state="unavailable";
   try{
    const [{central},{inbox,grants}]=await readViews(config,id,read);
    state=central?.length||inbox?.length||grants?.length?"review required":"pending";
   }catch{}
   records.push({org:config.org,port:server.address().port,state});
  }
  const status={environment:"local isolated",cycle:++cycles,checkedAt:new Date().toISOString(),
    realApprovals:false,records};
  const path=join(root,"status.json");
  writeFileSync(path+".next",JSON.stringify(status),{mode:0o600});
  renameSync(path+".next",path);
  return status;
 }
 const tick=()=>reading??=scan().finally(()=>{reading=null});
 try{
  for(const org of institutions){
   const config=localConfig(org,root),{id,read}=await pool.attach(config);
   const service=delivery(config,async()=>new Response(null,{status:403}),read);
   const server=httpService(service);
   server.listen(0,"127.0.0.1");
   await once(server,"listening");
   targets.push({config,server,id,read});
  }
  const first=await tick();
  if(first.records.some(r=>r.state!=="pending"))throw Error("Local checks failed");
  timer=setInterval(()=>tick().catch(()=>{process.exitCode=1;clearInterval(timer);stop()}),30000);
  return {root,first,stop};
 }catch(error){await stop();throw error}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077);
 const local=await startLocal();
 console.log("Local approval checks active",join(local.root,"status.json"));
 const close=()=>local.stop().then(()=>process.exit());
 process.once("SIGTERM",close);
 process.once("SIGINT",close);
}
