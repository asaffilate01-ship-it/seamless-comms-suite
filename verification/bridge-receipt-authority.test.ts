import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiptMatchesBinding } from '../src/modules/ecosystem/receipt-authority.ts';

const binding = {product:'dishbee',profile:'product',protocol:'bearer',externalTenant:'source-a',allowedScopes:['branch-a','branch-b'],contracts:['epos_report','event']};
const receipt = {runId:'request-a',authority:{product:'dishbee',contract:'epos_report',profile:'product'},scope:{tenantId:'source-a',scopeId:'branch-a'},status:'draft',result:{private:true}};
const allowed = (b = binding, r: unknown = receipt, id = 'request-a', contract?: string) => receiptMatchesBinding(b,r,id,contract);

test('current exact scope permits cached draft and expected contract',()=>{
  assert.equal(allowed(),true);
  assert.equal(allowed(binding,receipt,'request-a','epos_report'),true);
  assert.equal(allowed(binding,receipt,'request-a','event'),false);
  assert.equal(allowed(binding,receipt,'request-b'),false);
});
test('removing a collection, changing source tenant, product, specialist or contract refuses old receipt',()=>{
  for(const patch of [{allowedScopes:['branch-b']},{externalTenant:'source-b'},{product:'lawquo'},{profile:'finance'},{contracts:['event']}]) {
    assert.equal(allowed({...binding,...patch}),false);
  }
});
test('missing authority or malformed records fail closed (including pre-upgrade receiver)',()=>{
  for(const r of [null,[],{}, {...receipt,authority:undefined},{...receipt,authority:[]},{...receipt,scope:null},{...receipt,scope:[]}, {...receipt,scope:{tenantId:'source-a'}}, {...receipt,scope:{tenantId:'source-a',scopeId:['branch-a']}}]) assert.equal(allowed(binding,r),false);
});
test('same request ID is not enough to authorize a foreign collection or source',()=>{
  for(const scope of [{tenantId:'source-b',scopeId:'branch-a'},{tenantId:'source-a',scopeId:'foreign'}]) assert.equal(allowed(binding,{...receipt,scope}),false);
});
test('Lawquo receipt uses exact firm and case, never generic scope fallback',()=>{
  const b={...binding,product:'lawquo',externalTenant:'firm-a',allowedScopes:['case-a'],contracts:['lawquo_assessment']};
  const r={...receipt,authority:{product:'lawquo',contract:'lawquo_assessment',profile:'product'},scope:{firm_id:'firm-a',case_id:'case-a'}};
  assert.equal(allowed(b,r),true);
  assert.equal(allowed({...b,allowedScopes:['case-b']},r),false);
  assert.equal(allowed(b,{...r,scope:{tenantId:'firm-a',scopeId:'case-a'}}),false);
  assert.equal(allowed(b,{...r,scope:{firm_id:'firm-b',case_id:'case-a'}}),false);
});
test('signed Haccora binding accepts event metadata only',()=>{
  const b={...binding,product:'haccora',protocol:'haccora',contracts:['event','epos_report']};
  const r={...receipt,authority:{product:'haccora',contract:'event',profile:'product'}};
  assert.equal(allowed(b,r),true);
  assert.equal(allowed(b,{...r,authority:{...r.authority,contract:'epos_report'}}),false);
});
