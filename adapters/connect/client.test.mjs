import assert from "node:assert/strict";
import test from "node:test";
import {connectClient} from "./client.mjs";
const config = { origin:"https://example.invalid", tenantId:"uk", scopeId:"luton", credential:"z".repeat(40) };
test("client refuses insecure, credential-bearing and non-origin URLs",()=>{
 for (const origin of ["http://example.invalid","https://user@example.invalid","https://example.invalid/query"]) {
   assert.throws(()=>connectClient({...config,origin}));
 }
});
test("source persists before acknowledgement and never receives the lease",async()=>{
 const order=[];
 const client=connectClient({...config,fetchImpl:async(url,init)=>{
   const data=JSON.parse(init.body);
   order.push(data.action);
   assert.equal(init.redirect,"error");
   assert.equal(data.tenantId,"uk");
   assert.equal(data.scopeId,"luton");
   return Response.json({result:{id:"item",lease:"private",expiresAt:new Date(Date.now()+50000).toISOString()}});
 }});
 await client.consumeOne(async event=>{ assert.ok(!("lease" in event)); order.push("saved"); });
 assert.deepEqual(order,["claim","saved","ack"]);
 await assert.rejects(client.consumeOne(async()=>{ throw new Error("private"); }),/Source did not persist/);
 assert.deepEqual(order.slice(-2),["claim","retry"]);
});
test("publish pins source identity and refuses to expose provider errors",async()=>{
 const client=connectClient({...config,fetchImpl:async(url,init)=>{
   assert.equal(JSON.parse(init.body).tenantId,"uk");
   assert.equal(init.headers["idempotency-key"],"order:123");
   return new Response("sensitive",{status:403});
 }});
 await assert.rejects(client.publish({key:"order:123",eventType:"order.ready",recipient:{},message:{},tenantId:"foreign"}),/Connect request failed \(403\)/);
});

test("recordReceipt uses operator scope and never submits a recipient or message", async () => {
 const calls=[];
 const client=connectClient({...config,fetchImpl:async(url,init)=>{
   calls.push(JSON.parse(init.body));
   assert.equal(init.headers["idempotency-key"], "fixture-1");
   assert.equal(init.redirect, "error");
   return Response.json({id:"fixture",status:"queued"},{status:202});
 }});
 for (const extra of [{key:""},{message:{}},{recipient:{}},{metadata:{}},{tenantId:"other"},{scopeId:"other"}]) {
   assert.throws(()=>client.recordReceipt({key:"fixture-1",...extra}),/Receipt requires/);
 }
 assert.equal((await client.recordReceipt({key:"fixture-1"})).status,"queued");
 await client.recordReceipt({key:"fixture-1",eventType:"order.ready"});
 assert.deepEqual(calls,["connection.check","order.ready"].map(eventType=>({eventType,tenantId:"uk",scopeId:"luton"})));
});
