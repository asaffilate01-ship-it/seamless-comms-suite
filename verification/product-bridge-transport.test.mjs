import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductBridge,readBridgeResponse,validateEventId,validateRunId,accessFingerprint} from '../adapters/product-bridges/client.mjs';

const key='fixture-credential-never-used-for-live-calls';
const access={tenantId:'source-a',scopeId:'scope-a',revision:1,contract:'generic_draft',context:{source_ids:['record-a']},sources:[{id:'record-a'}]};
const input={actor:'actor',resourceId:'record-a',question:'Review',eventId:'request-a'};
const scope={firm_id:access.tenantId,case_id:access.scopeId,context_revision:1};
const fixture=(options={})=>createProductBridge({url:'https://gateway.invalid',key,resolveAccess:async()=>access,fetchImpl:async()=>Response.json({reviewRequired:true,text:'draft'}),...options});

test('valid draft preserves scoped request, explicit request ID, and second access check',async()=>{
 let checks=0,calls=0;
 const bridge=fixture({resolveAccess:async()=>{checks++;return access;},fetchImpl:async(url,init)=>{
  calls++;assert.equal(url.pathname,'/api/integrations/gateway');assert.equal(init.redirect,'error');
  assert.equal(init.headers['idempotency-key'],'request-a');assert.equal(init.headers.Authorization,`Bearer ${key}`);
  const body=JSON.parse(init.body);assert.equal(body.tenantId,'source-a');assert.equal(body.scopeId,'scope-a');assert.equal(body.key,undefined);
  return Response.json({reviewRequired:true,text:'draft'});
 }});
 assert.equal((await bridge.draft(input)).text,'draft');assert.equal(checks,2);assert.equal(calls,1);
});
test('response byte budget cancels streaming body without trusting absent or false length',async()=>{
 for(const headers of [{},{'content-length':'2'}]){
  let sent=0,cancelled=false;
  const body=new ReadableStream({pull(controller){sent++;controller.enqueue(new Uint8Array(50_001));},cancel(){cancelled=true;}});
  await assert.rejects(readBridgeResponse(new Response(body,{headers})),/too large/);
  assert.equal(cancelled,true);assert.ok(sent<=3);
 }
});
test('oversized declared length refuses immediately, error responses never expose upstream bodies',async()=>{
 let cancelled=false;
 const body=new ReadableStream({cancel(){cancelled=true;}});
 await assert.rejects(readBridgeResponse(new Response(body,{headers:{'content-length':'100001'}})),/too large/);
 assert.equal(cancelled,true);
 await assert.rejects(readBridgeResponse(new Response('private-secret',{status:503})),error=>error.message.includes('503')&&!error.message.includes('private-secret'));
});
test('UTF-8 budget measures bytes, supports split multibyte values, and rejects invalid encoding',async()=>{
 const bytes=new TextEncoder().encode(JSON.stringify({text:'€'}));
 const split=bytes.indexOf(0xe2)+1;
 const body=new ReadableStream({start(c){c.enqueue(bytes.slice(0,split));c.enqueue(bytes.slice(split));c.close();}});
 assert.deepEqual(await readBridgeResponse(new Response(body)),{text:'€'});
 await assert.rejects(readBridgeResponse(new Response(JSON.stringify({text:'€'.repeat(40_000)}))),/too large/);
 await assert.rejects(readBridgeResponse(new Response(new Uint8Array([0xff]))),/encoding/);
});
test('JSON must be a non-null object; malformed bodies produce a generic error',async()=>{
 for(const raw of ['null','[]','true','1','"text"','{private-secret'])await assert.rejects(readBridgeResponse(new Response(raw)),/^Error: Invalid bridge response$/);
});
test('invalid source scope or revision and explicit invalid idempotency keys fail before transport',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return Response.json({reviewRequired:true});};
 for(const eventId of ['','bad/id','x\n',null,'x'.repeat(101)])await assert.rejects(fixture({fetchImpl}).draft({...input,eventId}),/idempotency/);
 for(const patch of [{tenantId:''},{scopeId:'../bad'},{revision:Number.MAX_SAFE_INTEGER+1},{revision:-1},{contract:null}])await assert.rejects(fixture({fetchImpl,resolveAccess:async()=>({...access,...patch})}).draft(input),/Current source access/);
 assert.equal(calls,0);assert.doesNotThrow(()=>validateEventId(undefined));
});
test('changed source contract, tenant, scope or revision discards a draft without reissuing it',async()=>{
 for(const patch of [{contract:'epos_report'},{tenantId:'foreign'},{scopeId:'foreign'},{revision:2}]){
  let checks=0,calls=0;
  const bridge=fixture({resolveAccess:async()=>++checks===1?access:{...access,...patch},fetchImpl:async()=>{calls++;return Response.json({reviewRequired:true});}});
  await assert.rejects(bridge.draft(input),/changed/);assert.equal(calls,1);
 }
});
test('Lawquo validates receipt ID and request ID before any private context transfer',async()=>{
 for(const runId of ['.','..','foreign/path','%2e%2e','bad\n',null]){
  let calls=0;const bridge=fixture({fetchImpl:async()=>{calls++;return Response.json({runId});}});
  await assert.rejects(bridge.lawquoDraft({...input,scope,validateDraft:()=>true}),/Invalid receipt/);assert.equal(calls,1);
 }
 let calls=0;const bridge=fixture({fetchImpl:async()=>{calls++;return Response.json({});}});
 await assert.rejects(bridge.lawquoDraft({...input,eventId:undefined,scope,validateDraft:()=>true}),/idempotency/);assert.equal(calls,0);
 assert.equal(validateRunId('request-1:run'),'request-1:run');
});
test('Lawquo permission changes between receipt and evidence prevent evidence transfer',async()=>{
 let checks=0,calls=0;
 const bridge=fixture({resolveAccess:async()=>++checks===1?access:{...access,revision:2},fetchImpl:async()=>{calls++;return Response.json({runId:'run-1'});}});
 await assert.rejects(bridge.lawquoDraft({...input,scope,validateDraft:()=>true}),/Case access changed/);assert.equal(calls,1);
});
test('Lawquo successful draft rechecks access and invokes source validator with exact evidence IDs',async()=>{
 let checks=0,calls=0;
 const bridge=fixture({resolveAccess:async()=>{checks++;return access;},fetchImpl:async(url,init)=>{
  calls++;if(calls===1){assert.equal(url.pathname,'/api/integrations/events');assert.equal(JSON.parse(init.body).title,'Lawquo draft preparation requested');return Response.json({runId:'run-1'});}
  assert.equal(url.pathname,'/api/integrations/runs/run-1/context');return Response.json({status:'draft',reviewRequired:true,result:{text:'draft'}});
 }});
 const result=await bridge.lawquoDraft({...input,scope,validateDraft:(result,actualScope,ids)=>{assert.deepEqual(actualScope,scope);assert.deepEqual([...ids],['record-a']);return result;}});
 assert.deepEqual(result,{text:'draft'});assert.equal(calls,2);assert.equal(checks,3);
});
