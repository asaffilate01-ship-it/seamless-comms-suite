import {chromium} from 'playwright'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {activityPack} from './standards.mjs'
import {airCourse} from '../curriculum/aviation.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
try{
for(const format of ['cmi5','xapi']){
 const course=airCourse('aviation','airservice')
 const zip=await JSZip.loadAsync(await activityPack(course,format))
 const html=await zip.file('index.html').async('string')
 const actor={objectType:'Agent',account:{name:'anon',homePage:'https://test.invalid'}}
 const registration=randomUUID(),activity='https://test.invalid/activity'
 const q=new URLSearchParams({actor:JSON.stringify(actor),registration,endpoint:'https://test.invalid/xapi/',
  ...(format==='cmi5'?{fetch:'https://test.invalid/token',activityId:activity}:{auth:'Basic dGVzdA==',activity_id:activity})})
 const page=await browser.newPage({viewport:{width:390,height:800}})
 page.setDefaultTimeout(6500)
 const errors=[],records=new Map()
 let state,version=0,tokens=0,fail=true
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url()),path=url.pathname
  if(path==='/index.html')return route.fulfill({body:html,contentType:'text/html'})
  if(path==='/token'){tokens++;assert.equal(r.method(),'POST');return route.fulfill({json:{'auth-token':'Basic dGVzdA=='}})}
  if(!path.startsWith('/xapi/'))return route.abort()
  assert.equal(r.headers().authorization,'Basic dGVzdA==')
  assert.equal(r.headers()['x-experience-api-version'],'1.0.3')
  if(path.endsWith('/statements')){
   const s=r.postDataJSON()
   assert.deepEqual(s.actor,actor);assert.equal(s.context.registration,registration)
   assert.equal(s.object.id,activity)
   if(records.has(s.id))assert.deepEqual(records.get(s.id),s)
   records.set(s.id,s)
   if(fail){fail=false;return route.abort()}
   return route.fulfill({status:204})
  }
  if(url.searchParams.get('stateId')==='LMS.LaunchData')return route.fulfill({json:{launchMode:'Normal',contextTemplate:{extensions:{'https://w3id.org/xapi/cmi5/context/extensions/sessionid':randomUUID()}}}})
  if(r.method()==='PUT'){
   assert.equal(r.headers()[version?'if-match':'if-none-match'],version?'"'+version+'"':'*')
   state=r.postDataJSON();version++
  }
  return state?route.fulfill({headers:{ETag:'"'+version+'"'},json:state}):route.fulfill({status:404})
 })
 const open=()=>page.goto('https://test.invalid/index.html?'+q)
 await open()
 await page.getByText('Retry sync').click()
 await page.getByText('Connected · Progress saved').waitFor()
 await page.locator('#next').click()
 await page.waitForTimeout(200)
 await page.getByText('Save and exit').click()
 await page.getByText('Session saved.',{exact:false}).waitFor()
 await open()
 await page.getByText('Connected · Progress saved').waitFor()
 assert.equal(await page.locator('#progress').getAttribute('value'),'2')
 await page.evaluate(()=>{
  const select=document.querySelector('#classes')
  for(let n=0;n<select.options.length;n++){
   select.selectedIndex=n;select.dispatchEvent(new Event('change'))
   for(let k=0;k<7;k++)document.querySelector('#next').click()
  }
 })
 await page.getByText('Course completed · Progress saved').waitFor({timeout:30000})
 await page.getByText('Save and exit').click()
 await page.getByText('Session saved.',{exact:false}).waitFor()
 const all=[...records.values()]
 assert.equal(tokens,format==='cmi5'?2:0)
 assert.equal(all.filter(x=>x.verb.id.endsWith('/completed')).length,1)
 assert(all.at(-1).verb.id.endsWith('/terminated'))
 if(format==='cmi5')assert.equal(all.find(x=>x.result?.completion).context.contextActivities.category.length,2)
 assert.deepEqual(errors,[])
 console.log(format,'launch, lost ACK, retry, progress, resume, completion and exit verified')
 await page.close()
}
}finally{await browser.close()}
