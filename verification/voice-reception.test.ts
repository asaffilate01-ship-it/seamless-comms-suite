import { expect, test, mock } from "bun:test";
import {createHash} from "node:crypto";
import {bearerBinding} from "../src/modules/ecosystem/bridge-core";
mock.module("../src/modules/connect/dispatch.server",()=>({dispatchWhatsApp(){throw Error("No messaging");}}));
const {serveVoice}=await import("../src/modules/connect/connect.server");
const scope={tenantId:"dcrdsarvdlqfcicgwymq",scopeId:"recovery-uk"};
const binding={id:"fixture-voice",product:"motoresq",tenant:"02ea0c9b-e50f-4cef-b59e-13fbdd27027a",
 project:crypto.randomUUID(),serviceUser:crypto.randomUUID(),externalTenant:scope.tenantId,
 allowedScopes:[scope.scopeId],secretEnv:"OQ_BRIDGE_MOTORESQ_VOICE",protocol:"bearer",enabled:true,
 expiresAt:new Date(Date.now()+60000).toISOString(),contracts:["communication_event"],profile:"technical",dailyLimit:500};
const token="t".repeat(48);
const env={OMNIQORA_BRIDGES_JSON:JSON.stringify([binding]),OQ_MOTORESQ_VOICE_ENABLED:"true",OQ_BRIDGE_MOTORESQ_VOICE:token};
const req=(extra={},op="voice-review-v1",time=Date.now())=>new Request("https://fixture.invalid",{
 method:"POST",headers:{authorization:"Bearer "+token,"x-connect-operation":op,"x-event-timestamp":String(time),
 "idempotency-key":"voice-"+"a".repeat(64),"content-type":"application/json"},
 body:JSON.stringify({...scope,...extra})});
const phone={channel:"phone"};
test("voice answers and private staff markers stay limited to one workspace",async()=>{
 const rows:any[]=[];
 let active=true;
 const db={rpc:async()=>({data:active}),from:(name:string)=>{
   expect(name).toBe("communication_events");
   return {select(){return this},eq(){return this},maybeSingle:async()=>({data:rows[0]}),
   insert:async(row:any)=>{if(rows.length)return {error:{code:"23505"}};rows.push(row);return {error:null}}};
 }};
 const run=(request:Request,e=env)=>serveVoice(request,async()=>db as any,e);
 expect(()=>bearerBinding(req(phone),env)).toThrow();
 expect((await run(req(phone),{...env,OQ_MOTORESQ_VOICE_ENABLED:"false"})).status).toBe(403);
 expect((await run(req(phone,"voice-review-v1",1))).status).toBe(401);
 expect((await run(req({...phone,scopeId:"other"}))).status).toBe(403);
 expect((await run(req({...phone,recipient:"someone"}))).status).toBe(422);
 active=false;
 expect((await run(req(phone))).status).toBe(403);
 active=true;
 const answers=await (await run(req({},"voice-answers-v1"))).json();
 expect(createHash("sha256").update(JSON.stringify(answers)).digest("hex")).toBe("26d04d97730f7141e27b2400a4853dbd720805c1ac5f267350188b0b170b4c45");
 expect(rows.length).toBe(0);
 const replies=await Promise.all(Array.from({length:10},()=>run(req(phone))));
 expect(replies.every(r=>r.status===200)).toBe(true);
 expect(rows.length).toBe(1);
 expect(rows[0].event_type).toBe("voice.phone.review");
 expect(rows[0].recipient).toBeUndefined();
 expect((await run(req({channel:"whatsapp"}))).status).toBe(409);
});
