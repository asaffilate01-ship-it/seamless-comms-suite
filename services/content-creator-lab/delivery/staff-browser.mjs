import {firefox,webkit} from "playwright";
import {once} from "node:events";
import assert from "node:assert/strict";
import {sample,staffServer} from "./staff-server.mjs";
import {institutions} from "../education/connector.mjs";
import {tasks} from "./first-class.mjs";
import {roles} from "./intake.mjs";

const config=sample("skillfinch");
Object.assign(config,{auth:"https://identity.invalid",publicKey:"sb_publishable_test"});
const user=config.people.find(x=>x.role==="reviewer");
const token="sample."+Buffer.from(JSON.stringify({sub:user.id,exp:Date.now()/1000+3600,aal:"aal2"})).toString("base64url")+".test";
const provider=async(url,o)=>{
 assert.equal(o.headers.Authorization,"Bearer "+token);
 return Response.json({id:user.id,factors:[{status:"verified",factor_type:"totp"}]});
};
const listen=async server=>{
 server.listen(0,"127.0.0.1");await once(server,"listening");return "http://127.0.0.1:"+server.address().port;
};
for(const [name,engine] of [["FIREFOX_PATH",firefox],["WEBKIT_PATH",webkit]]){
 const browser=await engine.launch({executablePath:process.env[name]});
 const local=staffServer(),secure=staffServer([config],":memory:",provider);
 try{
  const url=await listen(local),auth=await listen(secure);
  const page=await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("dialog",d=>d.accept());
  await page.goto(url);
  const idle=()=>page.waitForFunction(()=>!document.body.inert&&document.querySelector("#desk h2"));
  await idle();
  const change=async(key,value)=>{await page.selectOption("#"+key,value);await idle()};
  const act=async (role,action)=>{
    const box=role==="course"?page.locator("#desk section").first():page.locator("article").filter({has:page.locator("h3").filter({hasText:new RegExp("^"+(role==="appealReviewer"?"Appeal reviewer":role),"i")})});
    await box.locator("input").fill("REF-12");
    await box.locator('button[value="'+action+'"]').click();
    await idle();
  };
  const checkAction=async(action,ref)=>{
    const [kind,key]=action.split("/");
    const panel=kind==="test"?page.locator('[data-test="'+key+'"]'):page.locator(".controls");
    if(kind==="test"&&!await panel.evaluate(el=>el.open))await panel.locator("summary").click();
    await panel.locator("input").fill(ref);
    await panel.locator('button[value="'+action+'"]').click();
    await idle();
  };
  for(const org of institutions){
   await change("org",org);
   for(const role of roles){
    await change("role",role);
    assert.equal(await page.locator("article").count(),role==="director"?9:1);
    for(const width of [360,768,1440]){
     await page.setViewportSize({width,height:820});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),org+" "+role+" "+width);
    }
   }
   await change("role","director");await act("director","accept");
   await change("role","reviewer");await act("reviewer","accept");
   await change("role","director");await act("reviewer","assign");
   await change("role","reviewer");await act("course","match");
   await page.getByText(/Matched locally/).waitFor();
   if(org==="skillfinch"){
    const rest=roles.filter(x=>!["reviewer","director","learner"].includes(x));
    for(const role of rest){await change("role",role);await act(role,"accept")}
    await change("role","director");
    for(const role of rest)await act(role,"assign");
    for(const [key,owner] of tasks){
     await change("role",owner);await checkAction("test/"+key+"/report","TEST-"+key);
    }
    await change("role","director");
    for(const [key] of tasks)await checkAction("test/"+key+"/confirm","VERIFY-"+key);
    await checkAction("seal","DIRECTOR-1");
    await page.getByText(/Checks confirmed/).waitFor();
    await checkAction("pause","HOLD-1");
    assert.equal(await page.locator('button[value="resume"]').count(),0);
    await change("role","reviewer");await checkAction("resume","RESUME-1");
    await page.getByText("0 / 13 verified",{exact:true}).waitFor();
   }
   await act("reviewer","withdraw");
   await page.getByText(/Pending review/).waitFor();
   console.log(name,org,"passed");
  }
  await page.route(auth+"/auth.js",r=>r.fulfill({contentType:"text/javascript",body:`
  window.supabase={createClient:()=>({auth:{
   getSession:async()=>({data:{session:{access_token:"${token}"}}}),
   signInWithPassword:async()=>({data:{}}),signOut:async()=>({}),
   mfa:{listFactors:async()=>({data:{totp:[]}}),
    enroll:async()=>({data:{id:"test",totp:{qr_code:"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>"}}}),
    challengeAndVerify:async x=>x.code==="123456"?{data:{}}:{error:"invalid"}}
  }})};`}));
  await page.goto(auth);
  assert.equal(await page.locator("#persona").isVisible(),false);
  await page.fill("[name=email]","synthetic@example.invalid");
  await page.fill("[name=password]","local-fixture");
  await page.click("#credentials button");
  await page.click("#enrol");
  await page.locator("#qr").waitFor();
  await page.fill("[name=otp]","123456");await page.click("#factor button");
  await idle();await page.getByText(/MFA verified/).waitFor();
  assert.equal(await page.locator("#qr").getAttribute("src"),null);
  await page.click("#logout");await page.locator("#credentials").waitFor();
  assert.equal(await page.locator("article").count(),0);
  assert.deepEqual(errors,[]);
  console.log(name,"MFA rehearsal passed");
 }finally{local.close();secure.close();await browser.close()}
}
