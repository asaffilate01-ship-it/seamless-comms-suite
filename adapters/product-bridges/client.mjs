const MAX_RESPONSE_BYTES = 100_000;
const SOURCE_ID = /^[A-Za-z0-9_.:-]{1,100}$/;
const RUN_ID = /^[A-Za-z0-9_.:-]{1,120}$/;

export function validateEventId(value, required = false) {
 if(value === undefined && !required)return;
 if(typeof value !== 'string' || !SOURCE_ID.test(value) || /[\r\n]/.test(value))throw new Error('A valid bridge idempotency key is required');
}

export function validateRunId(value) {
 if(typeof value !== 'string' || !RUN_ID.test(value) || /[\r\n]/.test(value) || value === '.' || value === '..')throw new Error('Invalid receipt');
 return value;
}

/** The source loader owns the permission and revision semantics. Never accept browser claims here. */
export function accessFingerprint(access) {
 if(!access || typeof access.tenantId !== 'string' || !SOURCE_ID.test(access.tenantId) || /[\r\n]/.test(access.tenantId) ||
    typeof access.scopeId !== 'string' || !SOURCE_ID.test(access.scopeId) || /[\r\n]/.test(access.scopeId) ||
    !Number.isSafeInteger(access.revision) || access.revision < 0 ||
    (access.contract !== undefined && (typeof access.contract !== 'string' || !SOURCE_ID.test(access.contract) || /[\r\n]/.test(access.contract)))) {
  throw new Error('Current source access is required');
 }
 return JSON.stringify([access.tenantId,access.scopeId,access.revision,access.contract??null]);
}

/** Bound decoded response bytes before accumulating them; never expose upstream error bodies. */
export async function readBridgeResponse(response) {
 if(!response.ok) {
  try { void response.body?.cancel().catch(()=>{}); } catch { /* preserve the refusal */ }
  throw new Error(`Omniqora request refused (${response.status}); keep the source fallback and inspect configuration`);
 }
 const declared = response.headers.get('content-length');
 if(declared && /^\d+$/.test(declared) && Number(declared)>MAX_RESPONSE_BYTES) {
  try { void response.body?.cancel().catch(()=>{}); } catch { /* preserve the size error */ }
  throw new Error('Bridge response too large');
 }
 const reader = response.body?.getReader();
 if(!reader)throw new Error('Invalid bridge response');
 const decoder = new TextDecoder('utf-8',{fatal:true});
 let size=0, raw='', complete=false;
 try {
  while(true) {
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>MAX_RESPONSE_BYTES)throw new Error('Bridge response too large');
   try {raw+=decoder.decode(value,{stream:true});} catch {throw new Error('Invalid bridge response encoding');}
  }
  try {raw+=decoder.decode();} catch {throw new Error('Invalid bridge response encoding');}
  complete=true;
 } finally {
  if(!complete) {try {void reader.cancel().catch(()=>{});} catch { /* preserve the read failure */ }}
  reader.releaseLock();
 }
 let result;
 try {result=JSON.parse(raw);} catch {throw new Error('Invalid bridge response');}
 if(!result || typeof result!=='object' || Array.isArray(result))throw new Error('Invalid bridge response');
 return result;
}

/** Server-only. resolveAccess must load current source permissions and authorised records, never browser claims. */
export function createProductBridge({url,key,resolveAccess,fetchImpl=fetch}) {
 if(typeof window!=='undefined')throw new Error('Product bridge is server-only');
 const base=new URL(url);
 if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/')throw new Error('Use the Omniqora HTTPS origin');
 if(typeof key!=='string'||key.length<32||/[\r\n]/.test(key)||typeof resolveAccess!=='function')throw new Error('Configure a private key and current source access resolver');
 async function send(path,body,eventId){
  validateEventId(eventId);
  const response=await fetchImpl(new URL(path,base),{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(60000),
   headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','x-event-timestamp':String(Date.now()),...(eventId?{'idempotency-key':eventId}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return readBridgeResponse(response);
 }
 return {
  async draft({actor,resourceId,question,eventId}){
   validateEventId(eventId);
   const a=await resolveAccess(actor,resourceId);const before=accessFingerprint(a);
   const result=await send('/api/integrations/gateway',{tenantId:a.tenantId,scopeId:a.scopeId,contract:a.contract,question,context:a.context,policy:{readOnly:true,noExternalActions:true,requireReview:true}},eventId);
   if(accessFingerprint(await resolveAccess(actor,resourceId))!==before)throw new Error('Source permissions or context changed; discard this draft');
   if(result.reviewRequired!==true)throw new Error('Invalid draft result');
   return result;
  },
  async lawquoDraft({actor,resourceId,scope,eventId,validateDraft}){
   if(typeof validateDraft!=='function')throw new Error('Use Lawquo validateOmniqoraDraft on every result');
   validateEventId(eventId,true);
   const a=await resolveAccess(actor,resourceId);const before=accessFingerprint(a);
   if(scope.firm_id!==a.tenantId||scope.case_id!==a.scopeId||scope.context_revision!==a.revision)throw new Error('Case scope changed');
   const receipt=await send('/api/integrations/events',{title:'Lawquo draft preparation requested',input:JSON.stringify(scope)},eventId);
   const runId=validateRunId(receipt.runId);
   // Recheck before sending any legal evidence; metadata-only submission does not grant access to documents.
   const current=await resolveAccess(actor,resourceId);
   if(accessFingerprint(current)!==before)throw new Error('Case access changed');
   const draft=await send(`/api/integrations/runs/${encodeURIComponent(runId)}/context`,{scope,context:current.context,sources:current.sources});
   if(accessFingerprint(await resolveAccess(actor,resourceId))!==before)throw new Error('Case access changed; discard draft');
   if(draft.status!=='draft'||draft.reviewRequired!==true)throw new Error('Draft is not ready');
   return validateDraft(draft.result,scope,new Set(current.sources.map(s=>s.id)));
  },
 };
}
