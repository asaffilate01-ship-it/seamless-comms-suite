import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {institutions} from '../education/connector.mjs'
import {learningStore} from './learning-store.mjs'
import {providers,gateway,forwarder} from './federation.mjs'
const check=v=>{if(!v)throw Error('Invalid record scope')}
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)
const valid=k=>typeof k==='string'&&/^[a-zA-Z0-9_-]{43,128}$/.test(k)
// Only provision private backend credentials. Actor identity originates at the MFA delivery desk.
export function central(db,bindings,{portfolio=false,send=fetch}={}){
 const clients=providers(bindings,portfolio)
 const grants=new Map()
 for(const {org,tenant,write,read} of bindings){
  check(institutions.includes(org)&&uuid(tenant))
  for(const [mode,key] of Object.entries({write,read})){
   check(valid(key)&&!grants.has(key))
   grants.set(key,{mode,org,tenant})
  }
 }
 check(grants.size)
 db.exec('pragma journal_mode=WAL; pragma busy_timeout=5000')
 const server=createServer(async(req,res)=>{
  const deny=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end()}
  try{
   if(req.url.startsWith("/xapi/"))return await gateway(req,res,clients,send)
   const g=grants.get(/^Bearer ([A-Za-z0-9_-]+)$/.exec(req.headers.authorization)?.[1])
   if(!g)return deny(401)
   const url=new URL(req.url,'https://records.invalid'),match=/^\/v1\/([^/]+)\/([^/]+)\/([^/]+)\/statements$/.exec(url.pathname)
   if(!match||match[1]!==g.org||match[2]!==g.tenant||!uuid(match[3]))return deny(403)
   const id=match[3],method=req.method
   if(method!==(g.mode==='write'?'PUT':'GET'))return deny(403)
   const param=method==='PUT'||url.searchParams.has('statementId')?'statementId':'registration'
   if(url.searchParams.size!==1||!uuid(url.searchParams.get(param)))return deny(400)
   let n=0;const chunks=[]
   for await(const chunk of req){n+=chunk.length;if(n>512000)return deny(413);chunks.push(chunk)}
   const body=Buffer.concat(chunks).toString()
   if(method==='PUT'){
    const x=JSON.parse(body)
    if(x.object.id!=='https://omniqora.itechlounge.co.uk/education/'+g.org+'/'+g.tenant+'/'+x.context.registration)return deny(403)
   }
   const principal={org:g.org,tenant:g.tenant,id,mfa:true}
   const r=learningStore(db,principal)({...principal,path:'/statements'+url.search,headers:req.headers,method,body})
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
  }catch{if(res.headersSent)res.destroy();else deny(400)}
 })
 if(clients.size){
  server.flush=forwarder(db,clients,send)
  let timer
  server.on('listening',()=>{
   const run=()=>server.flush().catch(()=>console.error('LRS delivery unavailable'))
   timer=setInterval(run,15000);timer.unref();run()
  })
  server.on('close',()=>clearInterval(timer))
 }
 return server
}
export function relay(db,{org,tenant,url,key},send=fetch){
 const target=new URL(url)
 check(institutions.includes(org)&&uuid(tenant)&&valid(key)&&target.protocol==='https:'&&target.origin===url)
 db.exec('create table if not exists lrs_receipt(destination,org,tenant,person,id,received,primary key(destination,org,tenant,person,id));')
 let busy=false
 return async function drain(){
  if(busy)return 0
  busy=true
  try{
   if(!db.prepare("select 1 from sqlite_master where name='activity_statements'").get())return 0
   const rows=db.prepare(`select person,id,body from activity_statements a where org=? and tenant=? and not exists
    (select 1 from lrs_receipt r where r.destination=? and r.org=a.org and r.tenant=a.tenant and r.person=a.person and r.id=a.id)
    order by a.rowid limit 100`).all(org,tenant,url)
   let count=0
   for(const row of rows){
    check(uuid(row.person)&&uuid(row.id))
    const res=await send(url+'/v1/'+org+'/'+tenant+'/'+row.person+'/statements?statementId='+row.id,{
     method:'PUT',redirect:'error',signal:AbortSignal.timeout(8000),
     headers:{Authorization:'Bearer '+key,'X-Experience-API-Version':'1.0.3','Content-Type':'application/json'},body:row.body})
    check(res.status===204&&res.headers.get('X-Experience-API-Version')==='1.0.3')
    db.prepare('insert or ignore into lrs_receipt values(?,?,?,?,?,?)').run(url,org,tenant,row.person,row.id,Date.now())
    count++
   }
   return count
  }finally{busy=false}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 const {LRS_DB,LRS_BINDINGS,PORT}=process.env
 check(LRS_DB?.startsWith('/')&&!LRS_DB.includes('..'))
 const mode=process.env.LRS_MODE??'ledger'
 check(['portfolio','ledger'].includes(mode))
 central(new DatabaseSync(LRS_DB),JSON.parse(LRS_BINDINGS),{portfolio:mode==='portfolio'}).listen(Number(PORT||3051),'127.0.0.1')
}
