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
   assert.equal(await page.getByText("Unavailable document",{exact:true}).isVisible(),true);
   // Measure the actual rendered text/background contrast; canvas converts CSS
   // OKLCH and RGB colors into sRGB without assuming the theme palette.
   for(const theme of ["light","dark"]){
    await page.evaluate(theme=>document.documentElement.classList.toggle("dark",theme==="dark"),theme);
    const ratios=await page.evaluate(()=>{
     const ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
     function rgba(color){ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];}
     function lum(c){return c.slice(0,3).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);}
     return [...document.querySelectorAll("nav a,#records p")].map(el=>{
      const fg=rgba(getComputedStyle(el).color);let bg=[255,255,255,255];
      for(let p=el;p;p=p.parentElement){const candidate=rgba(getComputedStyle(p).backgroundColor);if(candidate[3]===255){bg=candidate;break;}}
      const a=lum(fg),b=lum(bg);return{label:el.textContent,ratio:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)};
     });
    });
    for(const {label,ratio} of ratios)assert.ok(ratio>=4.5,`${theme} ${width}: ${label} contrast ${ratio.toFixed(2)} < 4.5`);
    await page.screenshot({path:"practice-ui-screenshots/"+width+"-"+theme+".png",fullPage:true});
   }
   await page.evaluate(()=>document.documentElement.classList.remove("dark"));
   await page.close();
  }
 }finally{await browser.close();}
 console.log("Isolated shared Practice components: responsive layout and keyboard actions passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
