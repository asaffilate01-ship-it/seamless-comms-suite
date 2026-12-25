import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {institutions} from "../education/connector.mjs";
import {roles,intake,validate} from "./intake.mjs";
import {staffServer,sample} from "./staff-server.mjs";

for(const org of institutions)test(org+" onboarding, independent decisions and withdrawal",async t=>{
 const c={...sample(org),auth:"https://identity.invalid",publicKey:"sb_publishable_fixture"};
 const directory=mkdtempSync(join(tmpdir(),"staff-"));
 let enabled=true;
 const auth=async(url,o)=>{
  assert.equal(url,c.auth+"/auth/v1/user");
  const p=c.people.find(x=>x.role===o.headers.Authorization.split(".")[2]);
  return Response.json({id:p.id,factors:[{status:enabled?"verified":"unverified",factor_type:"totp"}],
    app_metadata:{academic_delivery:{[org]:{tenant:c.tenant,role:p.role,active:enabled}}}});
 };
 const file=join(directory,"setup.sqlite");
 const server=staffServer([c],file,auth);
 server.listen(0,"127.0.0.1");await once(server,"listening");
 t.after(async()=>{await new Promise(r=>server.close(r));rmSync(directory,{recursive:true,force:true})});
 const base="http://127.0.0.1:"+server.address().port;
 const person=role=>c.people.find(p=>p.role===role);
 const call=async(role,payload,aal="aal2",origin=base)=>{
  const claims=Buffer.from(JSON.stringify({sub:person(role).id,exp:Date.now()/1000+90,aal})).toString("base64url");
  return fetch(base+"/setup/"+org,{method:payload?"POST":"GET",body:payload?JSON.stringify(payload):undefined,
   headers:{authorization:"Bearer test."+claims+"."+role,origin,"content-type":"application/json","x-rehearsal-role":"director"}});
 };
 let version=0;
 const make=(role,action)=>({role,action,request:randomUUID(),reason:"EVID-1",version,fingerprint:c.mapping.inbox[0].fingerprint});
 const act=async(by,role,action)=>{
  const data=make(role,action),res=await call(by,data);
  assert.equal(res.status,200,by+" "+action);
  const view=await res.json();assert.equal(view.version,++version);
  assert.equal(view.release,false);assert.equal((await (await call(by,data)).json()).version,version);
  return view;
 };
 for(const role of roles){
  assert.equal((await call(role,null,"aal1")).status,403);
  const r=await call(role);
  if(role==="learner"){assert.equal(r.status,403);continue}
  const view=await r.json();
  assert.equal(view.role,role);assert.equal(view.rows.length,role==="director"?9:1);
  assert.equal(view.packet,undefined);
 }
 assert.equal((await call("director",make("director","accept"),"aal2","https://other.invalid")).status,403);
 const stale=make("reviewer","accept");
 await act("director","director","accept");
 assert.equal((await call("reviewer",stale)).status,409);
 assert.equal((await call("director",make("reviewer","assign"))).status,409);
 await act("reviewer","reviewer","decline");
 for(const role of roles.filter(r=>!["learner","director"].includes(r))){
  await act(role,role,"accept");
  assert.equal((await call(role,make(role,"assign"))).status,409);
  await act("director",role,"assign");
 }
 assert.equal((await call("author",make("reviewer","match"))).status,409);
 assert.equal((await call("director",make("reviewer","match"))).status,409);
 assert.equal((await call("reviewer",{...make("reviewer","match"),fingerprint:"a".repeat(64)})).status,409);
 await act("reviewer","reviewer","return");
 const get=async()=> (await call("director")).json();
 assert.equal((await get()).packet,undefined);
 await act("reviewer","reviewer","match");
 const packet=(await get()).packet;
 assert.equal(packet.mapping.reviewer,person("reviewer").id);assert.equal(Object.keys(packet.staff).length,9);
 assert.equal(packet.release,false);
 enabled=false;assert.equal((await call("reviewer")).status,403);enabled=true;
 await act("reviewer","reviewer","withdraw");
 assert.equal((await get()).packet,undefined);
 await act("reviewer","reviewer","accept");
 await act("director","reviewer","assign");
 assert.equal((await get()).mapping.status,"pending");
 await act("reviewer","reviewer","match");
 await act("director","director","withdraw");
 assert.equal((await get()).count,0);
 await act("director","director","accept");
 assert.equal((await get()).count,1);
 await act("director","tutor","assign");
 await act("director","tutor","remove");
 assert.equal((await get()).packet,undefined);
 const other=intake(file);
 assert.equal(other.visit(c,person("director").id).version,version);
 assert.throws(()=>other.visit({...c,plan:"changed"},person("director").id));
 other.close();
});
test("Reject overlapping staff, unverified identity pairs, expired nominations and duplicate decisions",()=>{
 const c=sample("skillfinch"),bad=structuredClone(c);
 assert.throws(()=>validate({...c,mapping:null}));
 bad.people[1].id=c.author;assert.throws(()=>validate(bad));
 bad.people=c.people;bad.mapping.inbox[0].fingerprint="0".repeat(64);assert.throws(()=>validate(bad));
 let clock=Date.now();
 const ledger=intake(":memory:",true,()=>clock),id=c.author;
 const a={version:0,request:randomUUID(),role:"author",action:"accept",reason:"REF-1"};
 ledger.visit(c,id,a);
 assert.throws(()=>ledger.visit(c,id,{...a,action:"decline"}));
 clock+=90000000;
 assert.throws(()=>ledger.visit(c,id));ledger.close();
});
