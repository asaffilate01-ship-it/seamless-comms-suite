const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const fs=require("node:fs");
const pw=require("node:path").join(process.env.PRACTICE_UI_PW_ROOT,"package.json");
const {chromium}=createRequire(pw)("playwright");
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  fs.mkdirSync("practice-ui-screenshots",{recursive:true});
  for(const width of [360,768,1440]){
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.route("**/*",route=>route.request().url().startsWith("http://127.0.0.1:4179/")?route.continue():route.abort());
   await page.goto("http://127.0.0.1:4179/",{waitUntil:"networkidle"});
   const nav=page.getByRole("navigation",{name:"Practice workspace sections"});
   await nav.getByRole("link",{name:"Document review"}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"No horizontal overflow at "+width);
   await page.keyboard.press("Tab");
   assert.equal(await page.evaluate(()=>document.activeElement.textContent),"Document review");
   assert.equal(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle)!=="none",true,"Visible keyboard focus");
   await page.keyboard.press("Enter");assert.match(page.url(),/#records$/);
   const download=page.getByRole("button",{name:/Download Quarterly/});
   await download.focus();await page.keyboard.press("Enter");
   assert.equal(await page.getByRole("status").innerText(),"Selected fixture");
   assert.equal(await page.getByRole("button",{name:"Download Unavailable document"}).isDisabled(),true);
   await page.screenshot({path:"practice-ui-screenshots/"+width+".png",fullPage:true});
   await page.close();
  }
 }finally{await browser.close();}
 console.log("Isolated shared Practice components: responsive layout and keyboard actions passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
