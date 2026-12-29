import {createRoom} from './server.mjs'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import vm from 'node:vm'
const source=JSON.parse(readFileSync('deck.json')),total=source.length,poll=source.findIndex(x=>x.options?.length>1&&x.answer)
assert(poll>=0&&poll+1<total)
const root=mkdtempSync(join(tmpdir(),'bt-test-')),origin='https://pilot.invalid'
let server,base
async function launch(){
 server=createRoom(root,origin);server.listen(0,'127.0.0.1');await once(server,'listening')
 base='http://127.0.0.1:'+server.address().port
}
async function shut(){server.close();server.closeAllConnections();await once(server,'close')}
const hit=(path,cookie='',body,headers={})=>fetch(base+path,{method:body===undefined?'GET':'POST',body:body===undefined?undefined:Buffer.isBuffer(body)?body:JSON.stringify(body),headers:{cookie,origin,...headers}})
const get=async (path,cookie)=>(await hit(path,cookie)).json()
const act=async (cookie,op,args={},status=200)=>{
 const r=await hit('/action',cookie,{op,...args});const z=await r.json();assert.equal(r.status,status,JSON.stringify(z));return z
}
async function login(name){const key=JSON.parse(readFileSync(join(root,'access.json')))[name],r=await hit('/login','',{key});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
async function events(cookie){
 const ac=new AbortController()
 const response=await fetch(base+'/events',{headers:{cookie},signal:ac.signal})
 const reader=response.body.getReader();let buffer=''
 async function receive(type){
  for(;;){
   while(!buffer.includes('\n\n')){
    const {done,value}=await reader.read();assert(!done);buffer+=Buffer.from(value).toString()
   }
   const at=buffer.indexOf('\n\n'),part=buffer.slice(0,at);buffer=buffer.slice(at+2)
   if(part.startsWith('event: '+type+'\n'))return JSON.parse(part.split('data: ')[1])
  }
 }
 return {receive,close:()=>ac.abort()}
}
try{
 await launch()
 assert.equal((await hit('/me')).status,401)
 assert.equal((await hit('/login','',{key:'invalid'})).status,401)
 assert.equal((await hit('/login','',{key:'invalid'},{origin:'https://other.invalid'})).status,403)
 const t=await login('tutor'),s=await login('seat-1'),s2=await login('seat-2'),display=await login('display')
 const e=await events(s),f=await events(s2)
 await act(s,'start',{mode:'Hybrid'},403);await act(display,'ask',{text:'no'},403)
 await act(t,'slide',{index:total-1});await act(t,'slide',{index:total},400)
 await act(t,'slide',{index:poll});await act(t,'start',{mode:'Hybrid'})
 await act(s,'vote',{slide:poll,index:1});await act(s,'hand')
 assert.equal((await get('/me',t)).counts[1],1);assert.equal((await get('/me',t)).hands.length,1)
 assert.equal((await get('/me',s)).slide.answer,null)
 await act(t,'record',{title:'no consent'},400)
 await act(t,'record',{notice:true,title:'Hybrid test'})
 await act(s,'record',{notice:true,title:'attempt'},403)
 await act(s,'ask',{text:'Private name and question'})
 const id=(await get('/me',t)).queue[0].id
 assert(!JSON.stringify(await get('/me',s2)).includes('Private name'))
 const pcm=Buffer.alloc(8000);for(let i=0;i<4000;i++)pcm.writeInt16LE(Math.round(Math.sin(i*2*Math.PI*440/16000)*5000),2*i)
 const audio=(cookie,n)=>hit('/pcm',cookie,pcm,{'x-sequence':String(n)})
 assert.equal((await audio(s,0)).status,403)
 assert.equal((await audio(t,0)).status,200)
 assert.equal((await audio(t,0)).status,409)
 for(const view of [e,f])assert.deepEqual(Buffer.from(await view.receive('audio'),'base64'),pcm)
 await act(t,'answer',{id,text:'Edited question',answer:'Reviewed answer'})
 await act(t,'show')
 assert((await get('/me',display)).slide.answer)
 await act(s,'vote',{slide:poll,index:0},403)
 assert.equal((await audio(t,1)).status,200)
 await act(t,'slide',{index:poll+1})
 for(let n=2;n<8;n++)assert.equal((await audio(t,n)).status,200)
 await act(t,'stop');await act(t,'end')
 const recording=(await get('/me',t)).records[0]
 assert.equal(recording.seconds,2)
 const pre='/replay/'+recording.id+'/'
 for(const suffix of ['audio','info','vtt'])assert.equal((await hit(pre+suffix,s)).status,403)
 const evidence={id:recording.id,approved:true,consent:'Ref-TEST',vtt:'WEBVTT\n\n00:00:00.000 --> 00:00:01.900\nTest audio\n'}
 await act(s,'release',evidence,403)
 await act(t,'release',{...evidence,vtt:'invalid'},400)
 await act(t,'release',evidence)
 const info=await get(pre+'info',s)
 assert(!JSON.stringify(info).includes('Private name'));assert.equal(info.events[1].at,.25)
 assert.equal(info.events[1].data.question,'Edited question')
 assert.equal(info.events.at(-1).at,.5);assert.equal(info.events.at(-1).data.index,poll+1)
 const clip=Buffer.from(await (await hit(pre+'audio',s)).arrayBuffer())
 assert.equal(clip.length,64044);assert.equal(clip.toString('ascii',0,4),'RIFF')
 if(process.env.TEST_WAV)writeFileSync(process.env.TEST_WAV,clip)
 const seek=await hit(pre+'audio',s,undefined,{Range:'bytes=44-79'})
 assert.equal(seek.status,206);assert.deepEqual(Buffer.from(await seek.arrayBuffer()),pcm.subarray(0,36))
 assert((await (await hit(pre+'vtt',s)).text()).includes('Test audio'))
 await act(t,'delete',evidence,409)
 e.close();f.close();await shut();await launch()
 const t2=await login('tutor'),u=await login('seat-1')
 assert.equal((await get('/me',u)).records.length,1)
 await act(t2,'withdraw',evidence)
 assert.equal((await hit(pre+'audio',u)).status,403)
 await act(t2,'delete',evidence);assert.equal((await get('/me',t2)).records.length,0)
 for(const mode of ['In class','Remote']){
  await act(t2,'start',{mode});assert.equal((await get('/me',u)).mode,mode);await act(t2,'end')
 }
 await act(t2,'start',{mode:'Hybrid'})
 await act(t2,'record',{notice:true,title:'Recovery'})
 assert.equal((await audio(t2,0)).status,200)
 await shut()
 const fs=await import('node:fs')
 const saved=fs.readdirSync(root).find(x=>x.endsWith('json')&&x!=='access.json')
 const archived=JSON.parse(readFileSync(join(root,saved)));archived.done=false;archived.bytes=0
 writeFileSync(join(root,saved),JSON.stringify(archived));await launch()
 const restored=(await get('/me',await login('tutor'))).records[0]
 assert(restored.interrupted&&!restored.released&&restored.seconds===.25)
 const deck=JSON.parse(readFileSync('deck.json'));assert.equal(deck.length,total);assert(deck.every(x=>x.body&&x.lesson))
 let Processor;const blocks=[]
 vm.runInNewContext(readFileSync('public/mic.js','utf8'),{AudioWorkletProcessor:class{port={postMessage:b=>blocks.push(b)}},registerProcessor:(n,c)=>Processor=c})
 const worker=new Processor()
 for(let j=0;j<125;j++)worker.process([[new Float32Array(128).fill(.5)]])
 assert.equal(blocks.length,4);assert.equal(blocks[0][0],16384)
 const html=readFileSync('public/index.html','utf8'),js=readFileSync('public/app.js','utf8')
 for(const [,id] of js.matchAll(/(?:\$|show|click)\('([a-zA-Z]+)'/g))assert(html.includes('id="'+id+'"'),id)
 console.log('PASS · synthetic HTTP clients, modes, roles, live audio, slides, hands, votes, question privacy, caption and release gate, playback range, withdrawal, deletion, recovery, slide catalogue, worklet and controls')
}finally{if(server.listening)await shut();rmSync(root,{recursive:true,force:true})}
