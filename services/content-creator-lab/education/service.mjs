import { institutions, project } from './connector.mjs';
import { validate, schools } from '../web/course.js';

const reply = (body, status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export async function deliver(institution,space,rpc,targets,remote=fetch,expected=null) {
  const target = targets[institution];
  if (!target) return 'unbound';
  const binding = await rpc('omni_delivery_v1',{p_space:space});
  if (!binding || binding.institution!==institution || !uuid.test(binding.subject) ||
      !/^[0-9a-f]{64}$/.test(binding.token)) return 'unbound';
  const run = (action,event) => rpc('omni_course_v1',{
    p_space:space,p_subject:binding.subject,p_action:'interop_'+action,p_data:{institution,event}
  });
  const rows=await run('pending');
  if (!rows.length) return 'idle';
  const event=rows[0];
  if (rows.length!==1 || event.institution!==institution || !uuid.test(event.id) ||
    !uuid.test(event.course) || !Number.isSafeInteger(event.revision) || event.revision<1 ||
    !event.content?.classes?.length) throw Error('Invalid event');
  const response=await remote(target.url+'/rest/v1/rpc/'+(institution==='aviation'?'oq_aviation_stage_v1':'oq_stage_v1'),{
    method:'POST',headers:{apikey:target.key,'x-oq-delivery':binding.token,'content-type':'application/json'},
    body:JSON.stringify({p_event:event}),redirect:'error',signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw Error('Staging failed');
  const receipt=await response.json();
  if(receipt?.durable!==true || receipt.id!==event.id) throw Error('Missing durable receipt');
  if((await run('ack',event.id))?.id!==event.id) throw Error('Missing acknowledgement');
  return expected && event.id!==expected ? 'pending' : 'staged';
}

export async function service(request,{identity,rpc,targets,remote=fetch}) {
  try {
    if (request.method!=='POST' || request.headers.get('content-type')!=='application/json') return reply({},405);
    const authorization=request.headers.get('authorization');
    if(!authorization?.startsWith('Bearer ') || authorization.length>16000) return reply({},401);
    const auth=async path=>{
      const r=await remote(identity.url+path,{headers:{authorization,apikey:identity.key},
        redirect:'error',signal:AbortSignal.timeout(8000)});
      return r.ok?r.json():null;
    };
    const user=await auth('/auth/v1/user');
    if(!uuid.test(user?.id)||!user.factors?.some(f=>f.status==='verified'&&f.factor_type==='totp'))return reply({},403);
    const claims=JSON.parse(atob(authorization.split('.')[1].replaceAll('-','+').replaceAll('_','/')));
    if(claims.sub!==user.id||claims.aal!=='aal2'||!(claims.exp>Date.now()/1000))return reply({},403);
    // The native course RPC checks active tenant, entitlement and distinct staff roles.
    const reader=request.body.getReader(),decoder=new TextDecoder();
    let bytes=0,raw='';
    for(;;){
      const {value,done}=await reader.read();if(done)break;
      bytes+=value.length;
      if(bytes>6000000){await reader.cancel();return reply({},413)}
      raw+=decoder.decode(value,{stream:true});
    }
    const {institution,action,data}=JSON.parse(raw+decoder.decode());
    if(action==='access'){
      // Probe membership without triggering delivery or returning draft metadata.
      const grants=await Promise.all(institutions.map(async institution=>{
        const space=await rpc('omni_course_space_v1',{p_institution:institution});
        if(!uuid.test(space))return null;
        try {
          const rows=await rpc('omni_course_v1',{p_space:space,p_subject:user.id,p_action:'list',p_data:{institution}});
          return Array.isArray(rows)?institution:null;
        } catch(e) {
          if(e?.code==='42501')return null;
          throw e;
        }
      }));
      return reply({subject:user.id, institutions:grants.filter(Boolean)});
    }
    if(!institutions.includes(institution)||!['inventory','review_status','list','save','approve','read','review','review_step','live'].includes(action))return reply({},403);
    const space=await rpc('omni_course_space_v1',{p_institution:institution});
    if(!uuid.test(space))return reply({},403);
    const args={institution};
    // These staff reads must never enter the library's delivery retry path.
    const context={p_space:space,p_subject:user.id};
    if(action==='inventory'){
      const items=await rpc('omni_course_v1',{...context,p_action:'list',p_data:args});
      if(!Array.isArray(items))return reply({},502);
      const rows=items.map(({id,revision,title})=>{
        if(typeof id!=='string'||!uuid.test(id)||!Number.isSafeInteger(revision)||revision<1||typeof title!=='string')throw Error();
        return {id,revision,title};
      });
      return reply({subject:user.id,institution,rows});
    }
    if(action!=='list'){
      if(!uuid.test(data?.id)||!Number.isSafeInteger(data.revision)||data.revision<0)return reply({},400);
      Object.assign(args,{id:data.id,revision:data.revision});
    }
    if(action==='review_status'){
      if(typeof args.id!=='string'||args.revision<1)return reply({},400);
      const {status,remaining,interop}=await rpc('omni_course_v1',{...context,p_action:'review',p_data:args});
      if(!['unmapped','held','expired','approved','awaiting approval','review'].includes(status)
        ||typeof interop!=='boolean'||(status!=='unmapped'&&(!Number.isSafeInteger(remaining)||remaining<0)))return reply({},502);
      return reply({subject:user.id,...args,status,interop,remaining:status==='unmapped'?null:remaining});
    }
    if(action==='review_step')Object.assign(args,{task:data.task,step:data.step,evidence:data.evidence,citation:data.citation});
    if(action==='save'){
      const draft=validate(data.draft,true);
      if(draft.school!==schools[institution]||
          draft.classes.some((c,i)=>c.ids.length!==1||c.ids[0]!==i))return reply({},400);
      Object.assign(args,{draft,learner:project(draft,institution)});
    }
    const result=await rpc('omni_course_v1',{p_space:space,p_subject:user.id,p_action:action==='approve'?'interop_approve':action==='live'?'interop_live':action,p_data:args});
    if(action==='approve'||action==='list'){
      // Commit approval before network delivery. Reopening a library retries the oldest outstanding event.
      const delivery=await deliver(institution,space,rpc,targets,remote,action==='approve'?result.id:null).catch(()=>'pending');
      if(action==='approve')return reply({id:result.id,delivery});
    }
    return reply(result);
  }catch(e){
    return reply({},e?.code==='40001'?409:e?.code==='42501'?403:400);
  }
}
