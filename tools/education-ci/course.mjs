// Only called from a disposable, verified source tree. No provider clients.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [kind,org,source,root,edition,chrome]=process.argv.slice(2)
const school={skillfinch:'SkillFinch',traindirekt:'TrainDirekt',unipathway:'UniPathway'}[org]
const sha=b=>createHash('sha256').update(b).digest('hex')
const local=file=>import(pathToFileURL(resolve(file)))
const file=p=>read(resolve(root,p))
const count={}
const inc=k=>count[k]=(count[k]||0)+1
const lab='services/content-creator-lab/'
async function aat(){
 if(!chrome){
  const {JSDOM}=await import('jsdom')
  const dom=new JSDOM()
  globalThis.DOMParser=dom.window.DOMParser
  const {inspect}=await local(source)
  try{return await aatChecks(async(b,name)=>{
   try{return (await inspect(new File([b],'check.zip'),name)).aatLessons}
   catch(e){if(/Unsupported ZIP/.test(e.message))return -1;throw e}
  })}finally{dom.window.close()}
 }
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({headless:true,...(chrome?{executablePath:chrome}:{})})
 try{
  const page=await browser.newPage({serviceWorkers:'block'})
  await page.route('**/*',r=>r.request().url()==='https://test.invalid/'?r.fulfill({contentType:'text/html',body:'<!doctype html>'}):r.abort())
  await page.goto('https://test.invalid/')
  await page.context().setOffline(true)
  await page.addScriptTag({content:stripTypeScriptTypes(read(source,'utf8')).replace('export async function inspect','window.inspect = async function inspect')})
  await aatChecks((b,label)=>page.evaluate(async ([base,name])=>{
    const f=new File([Uint8Array.from(atob(base),c=>c.charCodeAt(0))],'check.zip')
    try {const r=await window.inspect(f,name);return r.aatLessons}
    catch(e){if(/Unsupported ZIP/.test(e.message))return -1;throw e}
   },[b.toString('base64'),label]))
  console.log('BROWSER '+browser.version())
 }finally{await browser.close()}
}
async function aatChecks(inspect){
  const rows=JSON.parse(file('catalogue.json')).filter(r=>r.org===org)
  assert.equal(new Set(rows.map(r=>r.version)).size,41)
  assert.equal(rows.length,41)
  const {default:Zip}=await import('jszip')
  async function check(b,label,want,key){
   const got=await inspect(b,label)
   assert.equal(got,want,key);inc(key)
  }
  for(const r of rows){
   const zip=await Zip.loadAsync(file(org+'/'+r.version+'/review.zip'))
   for(const fmt of ['scorm12','scorm2004']){
    const b=await zip.file('learner/'+fmt+'.zip').async('nodebuffer')
    assert.equal(sha(b),r.hashes[fmt])
    await check(b,school,r.lessons,'accepted')
    await check(b,'Other School',-1,'wrongSchool')
    const changed=Buffer.from(b);changed[10]^=1
    await check(changed,school,-1,'tamper')
    const altered=await Zip.loadAsync(b)
    const xml=await altered.file('imsmanifest.xml').async('string')
    assert.ok(xml.includes(r.version))
    altered.file('imsmanifest.xml',xml.replaceAll(r.version,r.version.replace('R3','R9')))
    await check(await altered.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),school,-1,'unknownRelease')
   }
  }
}
async function ms(){
 const ts=read(source,'utf8').split('export function MicrosoftReview(')
 assert.equal(ts.length,2)
 const code=stripTypeScriptTypes(ts[0].replace(/^import .*?from "react";/,''))
 const {matchMicrosoft:match}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
 const {microsoftDraft}=await local('services/education-link/microsoft.mjs')
 const catalogue=file('Private/catalogue.json'),index=new Blob([catalogue])
 const all=JSON.parse(catalogue),rows=all.filter(r=>r.org===org)
 assert.equal(rows.length,68);assert.equal(new Set(rows.map(r=>r.exam)).size,68)
 for(const r of rows){
  const path='Private/'+org+'/'+r.exam+'/'
  const draft=JSON.parse(file(path+'draft.json'))
  assert.equal(sha(JSON.stringify(draft)),r.course)
  assert.equal(sha(file(path+'bank.json')),r.bank)
  assert.equal(r.approved,false);assert.ok(r.version.startsWith('MS'+edition+'-'))
  for(const fmt of ['scorm12','scorm2004','xapi','cmi5']){
   const b=file('LMS/'+school+'/'+r.exam+'/'+fmt+'.zip')
   assert.equal(sha(b),r.hashes[fmt])
   const good=new Blob([b])
   assert.ok((await match(school,index,good)).startsWith(r.exam+' · '));inc('matched')
   await assert.rejects(match('Other',index,good));inc('wrongSchool')
   await assert.rejects(match(school,index,new Blob([b,'!'])));inc('tamper')
   await assert.rejects(match(school,new Blob([catalogue,' ']),good));inc('badCatalogue')
   const foreign=org==='skillfinch'?'UniPathway':'SkillFinch'
   await assert.rejects(match(school,index,new Blob([file('LMS/'+foreign+'/'+r.exam+'/'+fmt+'.zip')])));inc('foreignArchive')
  }
  await assert.rejects(match(school,index,new Blob([file(path+'qti.zip')])));inc('privateQTI')
  // Local interface fixture only. The mock never writes a decision.
  const modules=draft.classes.map(({content:c,ids})=>({
   title:c.title,objective:draft.outcomes[ids[0]],explanation:c.explanation,
   workedExample:c.workedExample,activity:c.activity,lab:c.lab,quiz:c.quiz,
   homework:c.homework,revision:c.revision,reading:c.reading,
   slides:c.slides.map(({title,body,support})=>({title,body,support}))
  }))
  const payload={title:draft.title,version:draft.version,modules}
  assert.equal(sha(JSON.stringify({title:draft.title,version:draft.version,classes:modules})),r.projected)
  const event={id:'fixture',course:r.id,revision:2,stage:'approved'}
  const call=(events=[event],data=payload,brand=org,cat=catalogue)=>microsoftDraft({
   scope:()=>({org:brand,tenant:'synthetic'}),inbox:()=>events,read:()=>data
  },'synthetic',event.id,cat)
  const got=call()
  assert.equal(got.published,false);assert.equal(got.state,'private_draft');assert.equal(got.revision,2);inc('privateDraft')
  assert.throws(()=>call([{...event,stage:'pending'}]));inc('pending')
  assert.throws(()=>call([event,{...event,id:'next',stage:'pending',revision:3}]));inc('stale')
  assert.throws(()=>call(undefined,{...payload,version:'obsolete'}));inc('wrongVersion')
  assert.throws(()=>call(undefined,{...payload,title:'modified'}));inc('badProjection')
  assert.throws(()=>call(undefined,undefined,'other'));inc('wrongScope')
  assert.throws(()=>call(undefined,undefined,org,Buffer.concat([catalogue,Buffer.from(' ')])));inc('badServerCatalogue')
 }
}
async function central(){
 const {prepare}=await local(lab+'aat/stage.mjs')
 const cat=file('catalogue.json'),rows=JSON.parse(cat)
 assert.equal(rows.length,123)
 for(const org of ['skillfinch','unipathway','traindirekt']){
  const set=rows.filter(r=>r.org===org)
  assert.equal(new Set(set.map(r=>r.version)).size,41)
  for(const r of set){
   const body=await prepare(root,org,r.version,sha(cat))
   assert.equal(body.action,'save');assert.equal(body.data.id,r.id);inc('verified')
   await assert.rejects(prepare(root,org,r.version,'invalid'));inc('wrongCatalogue')
  }
 }
}
try{
 if(kind==='aat')await aat()
 else if(kind==='ms')await ms()
 else if(kind==='central')await central()
 else throw Error('unknown suite')
 console.log('COUNTS '+JSON.stringify(count))
}catch(e){
 console.error(e.code||e.name, String(e.stack).split('\n').filter(s=>/^ +at /.test(s)).slice(0,3).join('\n'))
 process.exitCode=1
}
