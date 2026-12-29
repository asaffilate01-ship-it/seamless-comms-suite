// Private LMS backend client. Never expose the Basic credential to course packages.
import {institutions} from './connector.mjs'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const must=ok=>{if(!ok)throw Error('LMS record check failed')}
export function records({origin,org,key},send=fetch){
 must(institutions.includes(org)&&/^https:\/\/[a-z0-9.-]+$/.test(origin)&&new URL(origin).origin===origin&&
  typeof key==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(key))
 const authorization='Basic '+Buffer.from(org+':'+key).toString('base64')
 return (resource,{version='1.0.3',method='GET',query={},headers={},body}={})=>{
  must(['about','statements','agents','activities','activities/state','agents/profile','activities/profile'].includes(resource))
  must(['1.0.3','2.0.0'].includes(version))
  const h=new Headers(headers)
  h.set('authorization',authorization);h.set('x-experience-api-version',version)
  const params=new URLSearchParams(query).toString()
  return send(origin+'/xapi/'+resource+(params?'?'+params:''),{headers:h,method,body,
   redirect:'error',signal:AbortSignal.timeout(35000)})
 }
}
export async function probe(binding,send=fetch){
 const request=records(binding,send),ids=[]
 for(const version of ['1.0.3','2.0.0']){
  const call=async(resource,options,status=200)=>{
   const r=await request(resource,{...options,version})
   must(r.status===status&&r.headers.get('x-experience-api-version')===version)
   return r
  }
  must((await (await call('about')).json()).version.includes(version))
  const id=randomUUID(),registration=randomUUID()
  const actor={objectType:'Agent',account:{homePage:'https://probe.invalid/'+binding.org,name:randomUUID()}}
  const activityId='https://probe.invalid/activities/'+registration
  const statement={id,actor,verb:{id:'http://adlnet.gov/expapi/verbs/experienced'},
   object:{objectType:'Activity',id:activityId},context:{registration},timestamp:new Date().toISOString()}
  const query={statementId:id},headers={'content-type':'application/json'}
  for(let i=0;i<2;i++)await call('statements',{method:'PUT',query,headers,body:JSON.stringify(statement)},204)
  const saved=await (await call('statements',{query})).json()
  must(saved.id===id&&saved.actor.account.name===actor.account.name&&saved.context.registration===registration)
  ids.push({version,id})
  const state={agent:JSON.stringify(actor),registration,activityId,stateId:'probe'}
  await call('activities/state',{method:'PUT',query:state,headers:{...headers,'if-none-match':'*'},body:'{"page":7}'},204)
  const doc=await call('activities/state',{query:state})
  const tag=doc.headers.get('etag')
  must(tag&&(await doc.json()).page===7)
  await call('activities/state',{method:'DELETE',query:state,headers:{'if-match':tag}},204)
  await call('activities/state',{query:state},404)
 }
 return ids
}
export async function checkPortfolio(origin,keys,send=fetch){
 must(new Set(institutions.map(org=>keys[org])).size===institutions.length)
 const scopes=institutions.map(org=>({org,key:keys[org],origin}))
 for(const scope of scopes)records(scope,send)
 const probes=[]
 for(const scope of scopes)probes.push({org:scope.org,ids:await probe(scope,send)})
 for(const scope of scopes){
  const request=records(scope,send)
  for(const other of probes)if(other.org!==scope.org){
   for(const {version,id} of other.ids){
    const r=await request('statements',{query:{statementId:id},version})
    await r.body?.cancel()
    must(r.status===404&&r.headers.get('x-experience-api-version')===version)
   }
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {LMS_STAGING_ORIGIN:origin,LMS_STAGING_KEYS,LMS_ALLOW_SYNTHETIC}=process.env
 must(LMS_ALLOW_SYNTHETIC==='disposable-staging')
 const keys=JSON.parse(LMS_STAGING_KEYS)
 try{await checkPortfolio(origin,keys);console.log('Ten synthetic LMS probes and pairwise isolation passed')}
 catch{console.error('LMS staging verification failed');process.exitCode=1}
}
