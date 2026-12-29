import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
try{
 for(const width of [360,768,1440]){
  const page=await browser.newPage({viewport:{width,height:800},hasTouch:true})
  page.setDefaultTimeout(7000)
  await page.route('**/*',route=>{
   const file=new URL(route.request().url()).pathname
   if(['/live.js','/desk.css'].includes(file))return route.fulfill({body:readFileSync(new URL('.'+file,import.meta.url)),contentType:file.endsWith('js')?'text/javascript':'text/css'})
   return route.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/desk.css"><main></main><script type=module>
    import {livePanel} from '/live.js'
    const add=(p,t,text)=>{const e=document.createElement(t);p.append(e);e.textContent=text??'';return e}
    let state={revision:0,available:true,active:false}
    for(const role of ['tutor','learner'])livePanel({add,role,base:'/id',body:document.querySelector('main'),request:async(path,cmd)=>{
     if(window.withdrawn)throw Error()
     if(cmd?.action==='start')state={revision:1,active:true,title:'Flight updates',body:'14:30 estimated departure',lesson:1,position:0,total:2}
     if(cmd?.action==='signal')state.signal=cmd.value
     if(cmd?.action==='move')state={...state,body:'Check the updated board',position:1,revision:2}
     return {...state,owner:role==='tutor'&&state.active}
    }})
    </script>`})
  })
  await page.goto('https://test.invalid/')
  const tutor=page.locator('details').first(),student=page.locator('details').last()
  await tutor.locator('summary').focus();await page.keyboard.press('Enter')
  await tutor.getByText('Start lesson').tap()
  await student.locator('summary').tap()
  await student.getByText('Need help').tap()
  await student.getByText(/Response help/).waitFor()
  assert.equal(await student.getByText('Next').count(),0)
  await tutor.getByText('Next').tap()
  await tutor.getByText('Check the updated board').waitFor()
  assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await page.evaluate(()=>window.withdrawn=true)
  await student.getByText('Ready').tap()
  await student.getByText(/Access or slide changed/).waitFor()
  assert.equal(await student.locator('section').innerText(),'')
  console.log(width,'keyboard, touch, response and withdrawal passed')
  await page.close()
 }
}finally{await browser.close()}
