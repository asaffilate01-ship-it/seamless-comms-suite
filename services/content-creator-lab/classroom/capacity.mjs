import {createRoom} from './server.mjs'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=mkdtempSync(join(tmpdir(),'seats-')),origin='https://test.invalid',server=createRoom(root,origin)
server.listen(0,'127.0.0.1');await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port,keys=JSON.parse(readFileSync(join(root,'access.json')))
async function login(id){const r=await fetch(url+'/login',{method:'POST',headers:{origin},body:JSON.stringify({key:keys[id]})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
const controllers=[]
try{
 const teacher=await login('tutor')
 const action=async x=>{const r=await fetch(url+'/action',{method:'POST',headers:{origin,cookie:teacher},body:JSON.stringify(x)});assert.equal(r.status,200)}
 await action({op:'start',mode:'Hybrid'})
 const readers=await Promise.all(Array.from({length:65},async(_,i)=>{
  const cookie=await login('seat-'+(i+1))
  const ctrl=new AbortController();controllers.push(ctrl)
  const r=await fetch(url+'/events',{headers:{cookie},signal:ctrl.signal})
  assert.equal(r.status,200)
  return r.body.getReader()
 }))
 const checks=readers.map(async reader=>{
  let data=''
  while(!data.includes('event: audio\n')){
   const {value,done}=await reader.read();assert(!done);data+=Buffer.from(value).toString()
  }
  assert(data.includes('"index":41'));assert(data.includes('"active":65'))
 })
 await action({op:'slide',index:41})
 const r=await fetch(url+'/pcm',{method:'POST',headers:{origin,cookie:teacher,'x-sequence':'0'},body:Buffer.alloc(8000)})
 assert.equal(r.status,200);await Promise.all(checks)
 console.log('PASS · 65 synthetic local seat connections received updated slide and audio event')
}finally{controllers.forEach(c=>c.abort());server.close();server.closeAllConnections();rmSync(root,{recursive:true,force:true})}
