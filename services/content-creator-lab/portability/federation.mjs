import {pipeline} from 'node:stream/promises'
import {institutions} from '../education/connector.mjs'

const requireValid=ok=>{if(!ok)throw Error('Invalid LMS binding')}
const secret=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(k)
const allowed=/^\/xapi\/(?:about|statements|agents|activities|activities\/state|agents\/profile|activities\/profile)$/
const inbound=['accept','accept-language','content-type','if-match','if-none-match','if-modified-since','if-unmodified-since','x-experience-api-version']
const outbound=['content-type','content-language','etag','last-modified','allow','retry-after','x-experience-api-version','x-experience-api-consistent-through']

// One isolated data store per binding. No routing by query, Host, actor or forwarded header.
export function providers(bindings,portfolio=false){
 const origins=new Set(),keys=new Set(),scopes=new Set(),clients=new Map()
 function reserve(key){requireValid(secret(key)&&!keys.has(key));keys.add(key)}
 for(const {org,tenant,read,write,provider:p} of bindings){
  requireValid(institutions.includes(org)&&typeof tenant==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tenant))
  const scope=org+'/'+tenant.toLowerCase()
  requireValid(!scopes.has(scope));scopes.add(scope)
  reserve(read);reserve(write)
  if(p===undefined&&!portfolio)continue
  requireValid(p&&typeof p.origin==='string'&&/^https:\/\/[a-z0-9.-]+$/.test(p.origin)&&
   new URL(p.origin).origin===p.origin&&!origins.has(p.origin))
  origins.add(p.origin)
  reserve(p.lms);reserve(p.password)
  requireValid(typeof p.user==='string'&&/^[a-zA-Z0-9_.-]{1,128}$/.test(p.user))
  clients.set(basic(org,p.lms),{org,tenant,origin:p.origin,authorization:basic(p.user,p.password)})
 }
 if(portfolio)requireValid(institutions.every(org=>bindings.some(b=>b.org===org)))
 return clients
}
const basic=(user,password)=>'Basic '+Buffer.from(user+':'+password).toString('base64')

export async function gateway(req,res,clients,send){
 const stop=status=>{res.writeHead(status);res.end()}
 res.setHeader('cache-control','no-store')
 res.setHeader('x-content-type-options','nosniff')
 const client=clients.get(req.headers.authorization)
 if(!client){res.setHeader('www-authenticate','Basic realm="LMS"');return stop(401)}
 if(!allowed.test(req.url.split('?')[0])||req.url.includes('#'))return stop(404)
 if(!['GET','HEAD','PUT','POST','DELETE'].includes(req.method))return stop(405)
 if(req.headers['content-encoding'])return stop(415)
 const headers={authorization:client.authorization,'accept-encoding':'identity'}
 for(const name of inbound)if(req.headers[name]!==undefined)headers[name]=req.headers[name]
 const limit=32*1024*1024
 let size=0
 const chunks=[]
 for await(const chunk of req){
  size+=chunk.length
  if(size>limit)return stop(413)
  chunks.push(chunk)
 }
 if(size&&['HEAD','GET'].includes(req.method))return stop(400)
 const controller=new AbortController()
 res.once('close',()=>controller.abort())
 try{
  const response=await send(client.origin+req.url,{method:req.method,headers,
   body:size?Buffer.concat(chunks):undefined,redirect:'error',
   signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])})
  if((response.status>=300&&response.status<400&&response.status!==304)||response.status>=500||
     [401,403].includes(response.status)){
   await response.body?.cancel()
   return stop(502)
  }
  for(const name of outbound)if(response.headers.has(name))res.setHeader(name,response.headers.get(name))
  res.writeHead(response.status)
  if(response.body)await pipeline(response.body,res)
  else res.end()
 }catch{if(res.headersSent)res.destroy();else stop(502)}
}

// Durable second hop. A rejected statement backs off without blocking other learners.
export function forwarder(db,clients,send=fetch){
 db.exec(`create table if not exists upstream_delivery(
 origin text,org text,tenant text,person text,id text,received integer,retry integer,failures integer,
 primary key(origin,org,tenant,person,id));`)
 let busy=false
 return async function flush(){
  if(busy)return
  busy=true
  try{
   if(!db.prepare("select 1 from sqlite_master where name='activity_statements'").get())return
   const select=db.prepare(`select a.person,a.id,a.body,d.failures from activity_statements a
    left join upstream_delivery d on d.origin=? and d.org=a.org and d.tenant=a.tenant
    and d.person=a.person and d.id=a.id where a.org=? and a.tenant=? and d.received is null
    and coalesce(d.retry,0)<=? order by a.rowid limit 100`)
   await Promise.all(Array.from(clients.values(),async({org,tenant,origin,authorization})=>{
    for(const row of select.all(origin,org,tenant,Date.now())){
     let ok=false
     try{
      const r=await send(origin+'/xapi/statements?statementId='+encodeURIComponent(row.id),{
       method:'PUT',redirect:'error',signal:AbortSignal.timeout(8000),body:row.body,
       headers:{authorization,'content-type':'application/json','x-experience-api-version':'1.0.3'}})
      ok=r.status===204&&r.headers.get('x-experience-api-version')==='1.0.3'
      await r.body?.cancel()
     }catch{}
     const failures=ok?0:(row.failures??0)+1
     db.prepare('insert or replace into upstream_delivery values(?,?,?,?,?,?,?,?)')
      .run(origin,org,tenant,row.person,row.id,ok?Date.now():null,ok?null:Date.now()+Math.min(3600000,15000*2**Math.min(8,failures-1)),failures)
     if(!ok)console.warn('LRS forwarding pending',org)
    }
   }))
  }finally{busy=false}
 }
}
