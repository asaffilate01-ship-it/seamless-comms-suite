import {firefox,webkit} from 'playwright';
import fs from 'node:fs';import JSZip from 'jszip';import assert from 'node:assert/strict';
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const dir=resolve(process.argv[2]);
const bytes=fs.readFileSync(dir+'/Omniqora-Teaching-Packs.zip'),original=await JSZip.loadAsync(bytes);
for(const engine of [webkit,firefox]){
 const browser=await engine.launch();
 try{
 const page=await browser.newPage({viewport:{width:360,height:800},acceptDownloads:true});page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await page.route(/^https?:/,route=>route.abort());
 await page.goto(pathToFileURL(dir+'/Start.html').href);
 assert.equal(await page.locator('#cards article').count(),119);
 const widthCheck=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 async function download(id){
 const pending=page.waitForEvent('download');await page.locator('#'+id).click();const d=await pending;return fs.readFileSync(await d.path());
 }
 for(const width of [360,768,1440]){
 await page.setViewportSize({width,height:860});await widthCheck();
 if(width===1440)await page.screenshot({path:dir+'/review.png'});
 await page.selectOption('#org','SkillFinch');await page.fill('#find','aat2');assert.equal(await page.locator('article').count(),1);
 await page.locator('article button').first().press('Enter');await page.waitForSelector('#lesson');await widthCheck();
 await page.locator('#next').click();assert.match(await page.locator('#position').textContent(),/2 of/);
 await page.selectOption('#lesson',{index:1});
 if(width===360){
 for(const [id,file] of [['ppt','Lesson-2.pptx'],['work','Workbook.docx'],['practice','Practice.docx']])assert.ok((await download(id)).equals(await original.file('skillfinch/aat2/'+file).async('nodebuffer')));
 const bundle=await JSZip.loadAsync(await download('bundle'),{checkCRC32:true});assert.ok(bundle.file('Lesson-12.pptx'));assert.equal(Object.keys(bundle.files).length,16);
 assert.ok((await download('all')).equals(bytes));
 }
 await page.locator('#back').click();await page.locator('#reset').click();
 console.log(engine.name(),width,'passed');
 }
 const count=await page.evaluate(async()=>{
 let n=0;for(const b of [...document.querySelectorAll('article button')]){
 await b.onclick();if(document.querySelector('#course').hidden||!document.querySelector('#title').textContent)throw Error('missing');
 for(const opt of lesson.options){lesson.selectedIndex=opt.index;lesson.onchange();if(!$('body').textContent||!$('task').textContent)throw Error('empty');n++}
 $('back').click();
 }return n;});
 assert.equal(count,444);assert.deepEqual(errors,[]);console.log(engine.name(),count,'loaded')
 }finally{await browser.close()}
}
