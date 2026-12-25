import {createServer} from "node:http";
import {readFileSync,statSync} from "node:fs";
import {randomUUID as id,createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {institutions} from "../education/connector.mjs";
import {pathwaysFor} from "../curriculum/pilots.mjs";
import {intake,roles,validate} from "./intake.mjs";
const check=x=>{if(!x)throw Error("Access unavailable")};
export function sample(org){
 const until=new Date(Date.now()+86400000).toISOString(),tenant=id(),studioTenant=id(),course=id();
 const people=roles.map((role,i)=>({role,id:id(),label:"Candidate-"+(i+1),until,evidence:"REF-"+i,
  ...(role==="reviewer"?{qualification:"QUAL-23",independence:"COI-18"}:{})}));
 const author=people.find(x=>x.role==="author").id;
 const common={institution:org,revision:1,fingerprint:createHash("sha256").update(org).digest("hex")};
 return {build:"local-demo",org,tenant,studioTenant,author,people,expires:until,course,revision:1,registration:id(),run:id(),
  plan:pathwaysFor(org)[0].id,market:org==="unipathway"?"PK":org==="traindirekt"?"DE":"UK",
  mapping:{rights:"RIGHTS-7",central:[{...common,author,tenant_id:studioTenant,course,acknowledged:false,event_id:null}],
    inbox:[{...common,course:id(),event_id:id(),state:"pending_local_review"}]}};
}
async function verified(c,token,send){
 check(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token)&&token.length<12288);
 const response=await send(c.auth+"/auth/v1/user",{headers:{Authorization:token,apikey:c.publicKey},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
 check(response.ok);
 const u=await response.json(),claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url"));
 check(u.id===claims.sub&&claims.aal==="aal2"&&Number.isFinite(claims.exp)&&claims.exp>Date.now()/1000&&
  u.factors?.some(f=>f.status==="verified"&&f.factor_type==="totp"));
 const p=c.people.find(x=>x.id===u.id);
 check(p&&p.role!=="learner");
 if(p.role==="director"){
   const grant=u.app_metadata?.academic_delivery?.[c.org];
   check(grant?.role==="director"&&grant.active===true&&grant.tenant===c.tenant);
 }
 return p.id;
}
export function staffServer(configs,path,send=fetch){
 const synthetic=configs===undefined;
 const list=synthetic?institutions.map(sample):configs;
 check(list.length&&new Set(list.map(c=>c.org)).size===list.length);
 for(const c of list){
  validate(c);
  if(!synthetic)check(/^https:\/\/[a-z0-9.-]+$/.test(c.auth)&&/^sb_publishable_[\w-]+$/.test(c.publicKey));
 }
 const ledger=intake(synthetic?":memory:":path,synthetic);
 const files=new Map([["/",["staff.html","text/html"]],["/staff.js",["staff.js","text/javascript"]],
   ["/staff.css",["staff.css","text/css"]],["/auth.js",["../node_modules/@supabase/supabase-js/dist/umd/supabase.js","text/javascript"]]]);
 const server=createServer(async(req,res)=>{
  const reply=(code,obj)=>{res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(obj))};
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self' "+(synthetic?"":list.map(c=>c.auth).join(" ")));
  try{
   const host="127.0.0.1:"+server.address().port;
   check(req.headers.host===host&&(!req.headers.origin||req.headers.origin==="http://"+host));
   if(req.method==="GET"&&files.has(req.url)){
    const [file,type]=files.get(req.url);
    const bytes=readFileSync(new URL(file,import.meta.url));
    res.writeHead(200,{"Content-Type":type+"; charset=utf-8"});return res.end(bytes);
   }
   if(req.method==="GET"&&req.url==="/settings")return reply(200,{synthetic,roles,
     platforms:list.map(({org,auth,publicKey})=>({org,auth,publicKey}))});
   const c=list.find(x=>req.url==="/setup/"+x.org);
   check(c&&["GET","POST"].includes(req.method));
   const subject=synthetic?c.people.find(p=>p.role===req.headers["x-rehearsal-role"])?.id:await verified(c,req.headers.authorization,send);
   check(subject);
   let command;
   if(req.method==="POST"){
    check(req.headers.origin==="http://"+host&&req.headers["content-type"]==="application/json");
    let body="";
    for await(const part of req){body+=part;check(body.length<2048)}
    command=JSON.parse(body);check(command&&typeof command==="object");
   }
   try{return reply(200,ledger.visit(c,subject,command))}
   catch{return reply(command?409:403,{error:"Refresh the review and check eligibility."})}
  }catch{return reply(403,{error:"Verify your account and authenticator."})}
 });
 server.on("close",ledger.close);
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077);
 const file=process.env.EDU_STAFF_CONFIG;
 check(!process.env.RENDER&&!process.env.EDU_BIND_ALL);
 if(file)check(file.startsWith("/")&&statSync(file).isFile()&&!(statSync(file).mode&0o077));
 const server=staffServer(file?JSON.parse(readFileSync(file,"utf8")):undefined,file&&file+".sqlite");
 server.listen(Number(process.env.PORT||3090),"127.0.0.1",()=>console.log("Teaching setup",file?"private":"synthetic","http://127.0.0.1:"+server.address().port));
}
