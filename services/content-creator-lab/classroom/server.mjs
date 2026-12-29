import http from 'node:http'
import fs from 'node:fs'
import {randomBytes, randomUUID, createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const root=path.dirname(fileURLToPath(import.meta.url))
const deck=JSON.parse(fs.readFileSync(path.join(root,'deck.json')))
const sha=x=>createHash('sha256').update(x).digest('hex')
const token=()=>randomBytes(24).toString('base64url')
const wav=size=>{
 const b=Buffer.alloc(44)
 b.write('RIFF');b.writeUInt32LE(size+36,4);b.write('WAVEfmt ',8)
 for(const [at,v] of [[16,16],[24,16000],[28,32000],[40,size]])b.writeUInt32LE(v,at)
 for(const [at,v] of [[20,1],[22,1],[32,2],[34,16]])b.writeUInt16LE(v,at)
 b.write('data',36);return b
}
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status})}
const assert=(ok,msg='Access denied',status=403)=>{if(!ok)fail(msg,status)}
function clean(s,max=400){assert(typeof s==='string'&&s.trim()&&s.length<=max,'Check text length',400);return s.trim()}
function validVtt(text){
 const stamp='(?:[0-9]{2,}:)?[0-5][0-9]:[0-5][0-9]\\.[0-9]{3}'
 return /^WEBVTT\s/.test(text)&&new RegExp(stamp+' --> '+stamp+'\\s+[^\\s]').test(text)
}
export function createRoom(dir,origin){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const file=name=>path.join(dir,name)
 const stampFile=file('deck.sha256')
 const signature=sha(JSON.stringify(deck))
 if(fs.existsSync(stampFile)&&fs.readFileSync(stampFile,'utf8')!==signature)throw Error('Use a fresh private directory per course and cohort')
 if(!fs.existsSync(stampFile))fs.writeFileSync(stampFile,signature,{flag:'wx',mode:0o600})
 const keys=file('access.json')
 if(!fs.existsSync(keys)){
  const entries=['tutor','display',...Array.from({length:65},(_,j)=>'seat-'+(j+1))]
  fs.writeFileSync(keys,JSON.stringify(Object.fromEntries(entries.map(name=>[name,token()])),null,2),{flag:'wx',mode:0o600})
 }
 const roles=new Map(Object.entries(JSON.parse(fs.readFileSync(keys))).map(([name,k])=>[sha(k),name]))
 const sessions=new Map(),peers=new Map(),questions=new Map(),votes=new Map(),hands=new Set(),limits=new Map(),logins=new Map()
 let state={status:'waiting',mode:'Hybrid',slide:0,show:false,published:[]},host=null,take=null,seq=0
 const records=new Map()
 function save(r){
  const name=file(r.id+'.json')
  fs.writeFileSync(name+'.tmp',JSON.stringify(r),{mode:0o600});fs.renameSync(name+'.tmp',name)
 }
 function finish(r){
  const name=file(r.id+'.wav'),size=fs.statSync(name).size-44
  const fd=fs.openSync(name,'r+');fs.writeSync(fd,wav(size),0,44,0);fs.closeSync(fd)
  r.bytes=size;r.done=true;save(r)
 }
 for(const name of fs.readdirSync(dir).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n))){
  const r=JSON.parse(fs.readFileSync(file(name)))
  if(!r.done){r.interrupted=true;r.released=false;finish(r)}
  records.set(r.id,r)
 }
 function mark(type,data){
  if(!take)return
  take.events.push({at:take.bytes/32000,type,data});save(take)
 }
 function slide(){const {ch,area,lesson,title,body,options,answer}=deck[state.slide];return {ch,area,lesson,title,body,options,total:deck.length,answerable:!!answer,answer:state.show?answer:null,index:state.slide}}
 function stamp(){mark('slide',slide())}
 function stop(){if(take){finish(take);if(!take.bytes){fs.unlinkSync(file(take.id+'.json'));fs.unlinkSync(file(take.id+'.wav'));records.delete(take.id)}take=null}}
 function end(){stop();state.status='ended';host=null;lastAudio=0;state.audio=false;state.published=[];hands.clear();votes.clear();questions.clear()}
 const activeCount=()=>new Set([...peers.values()].map(p=>p.who).filter(w=>w.startsWith('seat-'))).size
 function snapshot(who,sid){
  const tutor=who==='tutor'
  return {...state,slide:slide(),recording:!!take,active:activeCount(),hand:hands.has(who),vote:votes.get(who),
   ...(tutor?{owner:host===sid,queue:[...questions.values()],hands:[...hands],chapters:deck.map((d,i)=>({ch:d.ch,lesson:d.lesson,i})).filter(d=>!d.i||d.ch!==deck[d.i-1].ch),counts:(deck[state.slide].options||[]).map((_,j)=>[...votes.values()].filter(v=>v===j).length)}:{}),
   records:[...records.values()].filter(r=>r.done&&r.bytes&&(tutor||r.released)).map(r=>({id:r.id,title:r.title,seconds:r.bytes/32000,released:r.released,interrupted:r.interrupted,captions:!!r.vtt}))}
 }
 function send(res,event,value){if(res.writableLength>512000){res.destroy();return}res.write('event: '+event+'\ndata: '+JSON.stringify(value)+'\n\n')}
 function sync(){for(const [res,p] of peers)send(res,'state',snapshot(p.who,p.sid))}
 function closeSession(sid){sessions.delete(sid);for(const [res,p] of peers)if(p.sid===sid)res.end();if(host===sid){end();sync()}}
 let lastHost=0,lastAudio=0
 const timer=setInterval(()=>{
  const now=Date.now()
  for(const [sid,s] of sessions)if(s.until<now)closeSession(sid)
  for(const [addr,a] of logins)if(a.until<now)logins.delete(addr)
  if(state.audio&&now-lastAudio>8000){state.audio=false;sync()}
  if(host&&now-lastHost>45000){end();sync()}
  for(const res of peers.keys())send(res,'ping',now)
 },10000)
 timer.unref()
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; media-src 'self' blob:; style-src 'self'; script-src 'self'")
  function json(x){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
  try{
   const url=req.url
   if(req.method==='GET'&&['/','/app.js','/mic.js','/room.css'].includes(url)){
    res.setHeader('Content-Type',url==='/'?'text/html; charset=utf-8':url.endsWith('css')?'text/css':'text/javascript; charset=utf-8')
    return res.end(fs.readFileSync(path.join(root,'public',url==='/'?'index.html':url.slice(1))))
   }
   const post=req.method==='POST'
   if(post)assert(req.headers.origin===origin,'Open the configured classroom URL')
   else assert(req.method==='GET')
   let buf=Buffer.alloc(0)
   if(post)for await(const chunk of req){assert(buf.length+chunk.length<600000,'Upload too large',413);buf=Buffer.concat([buf,chunk])}
   const content=()=>{try{return JSON.parse(buf.toString())}catch{fail('Invalid message')}}
   const cookie=(id,max)=>res.setHeader('Set-Cookie','room='+id+'; HttpOnly; SameSite=Strict; Max-Age='+max+'; Path=/'+(origin.startsWith('https:')?'; Secure':''))
   if(url==='/login'&&post){
    const ip=req.socket.remoteAddress,now=Date.now(),a=logins.get(ip)||{n:0,until:now+60000}
    assert(a.n<100,'Retry in a minute',429)
    const who=roles.get(sha(clean(content().key,100)))
    if(!who){a.n++;logins.set(ip,a);fail('Invalid classroom key',401)}
    for(const [k,s] of sessions)if(s.who===who)closeSession(k)
    const id=token();sessions.set(id,{who,until:Date.now()+43200000});cookie(id,43200);return json({who})
   }
   const sid=req.headers.cookie?.match(/(?:^|; *)room=([\w-]+)/)?.[1],session=sessions.get(sid)
   assert(session&&session.until>Date.now(),'Sign in to this class',401)
   const {who}=session,tutor=who==='tutor',seat=who.startsWith('seat-')
   if(url==='/logout'&&post){closeSession(sid);cookie('',0);return json({})}
   if(url==='/me'&&!post)return json({who,...snapshot(who,sid)})
   if(url==='/events'&&!post){
    assert(peers.size<160,'Room is full',429)
    res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Connection':'keep-alive'})
    peers.set(res,{who,sid});res.on('close',()=>{peers.delete(res);sync()});sync();return
   }
   const match=url.match(/^\/replay\/([a-f0-9-]{36})\/(info|audio|vtt)$/)
   if(match&&!post){
    const r=records.get(match[1]);assert(r?.done&&(tutor||r.released))
    if(match[2]==='info')return json({title:r.title,events:r.events,captions:!!r.vtt})
    if(match[2]==='vtt'){assert(r.vtt);res.setHeader('Content-Type','text/vtt; charset=utf-8');return res.end(r.vtt)}
    const size=r.bytes+44,range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),size-1):size-1
    assert(start<=end,'Range unavailable',416)
    res.setHeader('Content-Type','audio/wav');res.setHeader('Accept-Ranges','bytes')
    if(range){res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)}
    res.setHeader('Content-Length',end-start+1)
    const stream=fs.createReadStream(file(r.id+'.wav'),{start,end});stream.on('error',()=>res.destroy());stream.pipe(res);return
   }
   assert(post)
   if(url==='/pcm'){
    assert(tutor&&host===sid&&state.status==='live')
    assert(buf.length===8000,'Expected 250 ms of PCM',400)
    assert(+req.headers['x-sequence']===seq,'Audio order changed. Restart the microphone.',409)
    lastHost=lastAudio=Date.now();seq++
    if(!state.audio){state.audio=true;sync()}
    if(take){
     fs.appendFileSync(file(take.id+'.wav'),buf);take.bytes+=buf.length
     if(take.bytes>=32000*4*3600){stop();sync()}
    }
    const payload=buf.toString('base64')
    for(const [peer,p] of peers)if(p.who.startsWith('seat-'))send(peer,'audio',payload)
    return json({seq})
   }
   assert(url==='/action')
   const b=content(),op=b.op
   if(!tutor){
    assert(seat&&state.status==='live')
    if(op==='ask'){
     assert(Date.now()-(limits.get(who)||0)>2500&&questions.size<120,'Wait before submitting another question',429)
     const id=randomUUID();questions.set(id,{id,who,text:clean(b.text)});limits.set(who,Date.now())
    }else if(op==='hand'){hands.has(who)?hands.delete(who):hands.add(who)}
    else if(op==='vote'){assert(!state.show&&b.slide===state.slide&&Number.isInteger(b.index)&&deck[state.slide].options?.[b.index]);votes.set(who,b.index)}
    else fail('Tutor action',403)
   }else if(op==='start'){
    assert(!host&&['Remote','In class','Hybrid'].includes(b.mode))
    host=sid;lastHost=Date.now();seq=0;state.status='live';state.mode=b.mode;state.published=[];state.show=false
   }else if(['release','withdraw','delete'].includes(op)){
    const r=records.get(b.id);assert(r?.done)
    if(op==='release'){
     const vtt=clean(b.vtt,500000)
     assert(b.approved===true&&validVtt(vtt),'Confirm review and provide valid WebVTT cues',400)
     r.consent=clean(b.consent,160);r.vtt=vtt;r.released=true;r.reviewedAt=new Date().toISOString();save(r)
    }else if(op==='withdraw'){r.released=false;save(r)}
    else{assert(!r.released,'Withdraw before deleting',409);fs.unlinkSync(file(r.id+'.json'));fs.unlinkSync(file(r.id+'.wav'));records.delete(r.id)}
   }else if(op==='slide'&&(!host||host===sid)){
    assert(Number.isInteger(b.index)&&deck[b.index],'Slide unavailable',400)
    state.slide=b.index;state.show=false;votes.clear();stamp()
   }else{
    assert(host===sid)
    lastHost=Date.now()
    if(op==='pulse')return json({seq})
    if(op==='muted'){state.audio=false;stop()}
    else if(op==='record'){
     assert(!take&&b.notice===true,'Confirm the recording notice',400)
     const id=randomUUID(),title=clean(b.title,120)
     fs.writeFileSync(file(id+'.wav'),wav(0),{mode:0o600,flag:'wx'})
     take={id,title,bytes:0,events:[],released:false,started:new Date().toISOString()}
     records.set(id,take);stamp()
    }else if(op==='stop'){stop()}
    else if(op==='end'){end()}
    else if(op==='show'){state.show=true;stamp()}
    else if(op==='clear'){hands.delete(b.who)}
    else if(op==='ignore'){questions.delete(b.id)}
    else if(op==='answer'){
     assert(questions.has(b.id),'Question already handled',409)
     const qa={question:clean(b.text),answer:clean(b.answer,800)}
     questions.delete(b.id);state.published=[...state.published.slice(-29),qa];mark('qa',qa)
    }else fail('Unknown action')
   }
   sync();json({seq})
  }catch(e){res.statusCode=e.status||500;json({error:e.status?e.message:'Room storage error. Check server.'})}
 })
 server.on('close',()=>{clearInterval(timer);stop()})
 return server
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||4180),origin=process.env.ROOM_ORIGIN||'http://localhost:'+port
 if(origin!=='http://localhost:'+port&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))throw Error('Set ROOM_ORIGIN to an exact HTTPS origin')
 const dir=process.env.ROOM_DATA||path.join(root,'private')
 createRoom(dir,origin).listen(port,'127.0.0.1',()=>console.log('Open '+origin+'  |  Private keys in '+path.join(dir,'access.json')))
}
