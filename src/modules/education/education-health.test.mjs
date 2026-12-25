import { readiness } from './receivers.server.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const destinations=['lessonahead','ilmvero','aviation','skillfinch','stemcoach','aldermere','dispatchdeck','traindirekt','quantminster','unipathway'];
for(const fault of ['none','space','delivery','wrong scope','offline'])test('Private receiver readiness · '+fault,async()=>{
  const calls=[],spaces=new Map(),tokens=new Map();
  const db={async rpc(name,args){
    if(name==='omni_course_space_v1'){
      const org=args.p_institution;
      if(fault==='space' && org==='ilmvero')throw Error('offline');
      const space=randomUUID();spaces.set(space,org);return {data:space};
    }
    if(name!=='omni_delivery_v1')throw Error('unknown');
    const institution=spaces.get(args.p_space);
    if(fault==='delivery'&&institution==='ilmvero')throw Error('not paired');
    const token=randomUUID();tokens.set(token,institution);
    return {data:{institution,token}};
  }};
  const fetch=async (url,opts)=>{
    const event=JSON.parse(opts.body).p_event;
    const org=tokens.get(opts.headers['x-oq-delivery']);
    calls.push({org,url,probe:event.probe,scope:event.institution,redirect:opts.redirect});
    if(org==='ilmvero'&&fault==='offline')throw Error('offline');
    return Response.json({ready:true,institution:fault==='wrong scope'&&org==='ilmvero'?'other':org});
  };
  const result=await readiness(async(name,args)=>(await db.rpc(name,args)).data,fetch);
  assert.deepEqual(Object.keys(result).sort(),['receivers','storage']);
  assert.equal(result.storage,fault==='space'?9:10);
  assert.equal(result.receivers,fault==='none'?10:9);
  const expected=destinations.filter(o=>o!=='ilmvero'||!['space','delivery'].includes(fault));
  assert.deepEqual(calls.map(x=>x.org).sort(),expected.sort());
  for(const x of calls){
    assert.equal(x.scope,x.org);assert.equal(x.probe,true);assert.equal(x.redirect,'error');
    const u=new URL(x.url);assert.equal(u.protocol,'https:');
    assert.equal(u.pathname,'/rest/v1/rpc/'+(x.org==='aviation'?'oq_aviation_stage_v1':'oq_stage_v1'));
  }

});
