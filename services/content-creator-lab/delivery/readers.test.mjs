import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID as uid} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {cluster,localConfig} from "./local-readers.mjs";
import {reader,readViews} from "./sync.mjs";
import {delivery} from "./private-service.mjs";
import {institutions,project} from "../education/connector.mjs";
import {pack} from "../curriculum/pilots.mjs";

export async function seed(pool,c,target){
 const {schema:s,id}=target,r=c.runs[id],event=uid(),reviewer=uid(),connector=uid();
 const sql=pool.db;
 await sql.query(`insert into ${s}.revisions values($1,$2,1,$3,$4)`,[id,r.exchange.course,uid(),JSON.stringify({learner:project(pack(r.plan,c.org),c.org)})]);
 await sql.exec(`
 insert into ${s}.releases select space,course,revision,'${event}','${reviewer}' from ${s}.revisions;
 insert into ${s}.receipts values('${event}','${connector}');
 insert into ${s}.members values('${id}','reviewer','${reviewer}');
 insert into ${s}.delivery values('${id}','${connector}',true);
 insert into ${s}.drafts select '${c.org}',course,revision,'${event}','pending_local_review',staff->'learner' from ${s}.revisions;
 insert into ${s}.users(id) values('${reviewer}');`);
 for(const [role,user] of Object.entries(r.staff))
   await sql.query(`insert into ${s}.users(id,raw_app_meta_data) values($1,$2)`,[user,JSON.stringify({academic_delivery:{[c.org]:{role,tenant:c.tenant,active:true}}})]);
 await sql.exec(`insert into ${s}.mfa_factors select id,'verified' from ${s}.users`);
}
test("Restricted local views across all institutions",async t=>{
 const root=mkdtempSync(join(tmpdir(),"isolated-readers-")),pool=await cluster();
 t.after(async()=>{await pool.close();rmSync(root,{recursive:true,force:true})});
 const targets=[];
 for(const org of institutions){
   const c=localConfig(org,root),target=await pool.attach(c);
   targets.push({c,...target});
   assert.deepEqual(await readViews(c,target.id,target.read),[{central:null},{inbox:null,grants:null}]);
 }
 for(const [i,target] of targets.entries()){
   const {c,id,schema,read}=target,r=c.runs[id],other=targets[(i+1)%targets.length];
   for(const side of ["studio","receiver"]){
     const {name,view}=reader(c.org,id,side);
     const foreign=reader(other.c.org,other.id,side).view;
     const opposite=reader(c.org,id,side==="studio"?"receiver":"studio").view;
     await assert.rejects(read(name,"select 1"),/Unbound/);
     const asRole=sql=>pool.db.transaction(async tx=>{
       await tx.exec("set local role "+name);
       return tx.query(sql);
     });
     for(const obj of [schema+".users",schema+".revisions",foreign,opposite])
       await assert.rejects(asRole("select * from "+obj),e=>e.code==="42501");
     const perms=await asRole(`select has_table_privilege(current_user,'${view}','INSERT,UPDATE,DELETE') as writable`);
     assert.equal(perms.rows[0].writable,false);
   }
   await seed(pool,c,target);
   const auth=async(_,o)=>{
     const role=o.headers.Authorization.split(".")[2];
     return Response.json({id:r.staff[role],factors:[{status:"verified"}],
       app_metadata:{academic_delivery:{[c.org]:{tenant:c.tenant,role,active:true}}}});
   };
   const svc=delivery(c,auth,read);
   const call=(role,decision,aal="aal2")=>{
     const claims=Buffer.from(JSON.stringify({sub:r.staff[role],aal,exp:Date.now()/1000+90})).toString("base64url");
     return svc.handle({method:decision?"POST":"GET",path:"/runs/"+id+(decision?"/decisions":"/office"),
       headers:{authorization:"Bearer test."+claims+"."+role},body:JSON.stringify(decision)});
   };
   const act=async(role,action,revision,payload)=>assert.equal((await call(role,{action,revision,request:uid(),payload:{reason:"Synthetic only",...payload}})).status,200);
   try{
     await act("author","draft",0,{});
     await act("reviewer","review",1,{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
     await act("registrar","enrol",2,{route:"private",consent:"Yes",eligibility:"Yes",supportReview:"Yes",tutorCheck:"Yes"});
     for(const role of Object.keys(r.staff)){
       assert.equal((await call(role)).status,200,c.org+" "+role);
       assert.equal((await call(role,undefined,"aal1")).status,403);
     }
     await pool.db.exec(`delete from ${schema}.receipts`);
     assert.equal((await call("learner")).status,403);
     await pool.db.exec(`insert into ${schema}.receipts select event_id,subject from ${schema}.releases cross join ${schema}.delivery`);
     assert.equal((await call("learner")).status,200);
     await pool.db.exec(`update ${schema}.users set raw_app_meta_data=null where id='${r.staff.tutor}'`);
     assert.equal((await call("learner")).status,403);
   }finally{svc.close()}
 }
});
