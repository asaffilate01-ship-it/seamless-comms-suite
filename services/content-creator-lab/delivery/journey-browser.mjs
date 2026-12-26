import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delivery, httpService } from "./private-service.mjs";
import { rehearsalStaff } from "./operations.mjs";
import { institutions } from "../education/connector.mjs";
import { pack, pathwaysFor } from "../curriculum/pilots.mjs";
import { once } from "node:events";
function setup(t, org = "skillfinch") {
  const root = mkdtempSync(tmpdir() + "/private-learning-");
  const id = randomUUID(),
    tenant = randomUUID(),
    registration = randomUUID();
  const staff = Object.fromEntries(
    Object.keys(rehearsalStaff).map((k) => [k, randomUUID()]),
  );
  const plan = ["skillfinch","unipathway"].includes(org)?"accounts":pathwaysFor(org)[0].id;
  const config = {
    org,
    tenant,
    path: root + "/db",
    publicKey: "test",
    auth: "https://auth.invalid",
    runs: {
      [id]: {
        market:
          org === "traindirekt" ? "DE" : org === "unipathway" ? "PK" : "UK",
        staff,
        plan,
        registration,
      },
    },
  };
  let active = true;
  const auth = async (url, opts) => {
    assert.equal(url, config.auth + "/auth/v1/user");
    const role = opts.headers.Authorization.split(".")[2];
    return Response.json({
      id: staff[role],
      factors: [{ status: "verified" }],
      app_metadata: { academic_delivery: { [org]: { role, tenant, active } } },
    });
  };
  let s = delivery(config, auth);
  t.after(() => {
    s.close();
    rmSync(root, { recursive: true, force: true });
  });
  const token = (role, aal = "aal2") =>
    "Bearer test." +
    Buffer.from(
      JSON.stringify({ aal, sub: staff[role], exp: Date.now() / 1000 + 300 }),
    ).toString("base64url") +
    "." +
    role;
  const call = (role, route = "", method = "GET", body, headers = {}) =>
    s.handle({
      method,
      path: "/runs/" + id + route,
      headers: {
        authorization: token(role),
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  let rev = 0;
  async function act(role, action, payload = {}, status = 200) {
    const res = await call(role, "/decisions", "POST", {
      action,
      request: "r" + rev,
      revision: rev,
      payload: { reason: "Independent test evidence", ...payload },
    });
    assert.equal(res.status, status, action);
    if (status === 200) rev++;
  }
  const restart = () => {
    s.close();
    s = delivery(config, auth);
  };
  return {
    call,
    act,
    token,
    id,
    staff,
    config,
    registration,
    service: s,
    restart,
    revoke: () => (active = false),
  };
}
import {firefox,webkit} from "playwright";
import {readFileSync} from "node:fs";
for(const engine of [firefox,webkit])test(engine.name()+" private academic journey",async t=>{
 const browser=await engine.launch({executablePath:process.env[engine.name().toUpperCase()+"_PATH"]});
 t.after(()=>browser.close());
 const {act,service,token,call}=setup(t);
 await act("author","draft");
 const p=await browser.newPage({viewport:{width:360,height:780}});
 let role;
 p.setDefaultTimeout(15000);
 p.on("dialog",d=>d.accept());
 const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.route("**/*",async r=>{
   const url=new URL(r.request().url()),path=url.pathname;
   if(url.origin!=="https://synthetic.invalid")return r.abort();
   if(path==="/auth.js")return r.fulfill({contentType:"text/javascript",body:'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"test"}}}),onAuthStateChange:()=>{}}})}'});
   if(path==="/settings")return r.fulfill({json:{auth:url.origin,publicKey:"test"}});
   if(path.startsWith("/runs")){
    const res=await service.handle({method:r.request().method(),path,headers:{authorization:token(role),"content-type":"application/json"},body:r.request().postData()||""});
    return r.fulfill({status:res.status,json:await res.json()});
   }
   if(!["/","/desk.css","/desk.js","/editor.js","/workspace.js"].includes(path))return r.abort();
   return r.fulfill({contentType:path==="/"?"text/html":path.endsWith("css")?"text/css":"text/javascript",body:readFileSync("delivery"+(path==="/"?"/desk.html":path))});
 });
 const enter=async r=>{role=r;await p.goto("https://synthetic.invalid/");await p.locator(".deskNav").waitFor()};
 const summary=text=>p.locator("summary").filter({hasText:text}).first();
 const button=name=>p.getByRole("button",{name,exact:true});
 const submit=async b=>{
   const response=p.waitForResponse(r=>r.request().method()==="POST");
   await b.click();
   assert.equal((await response).status(),200);
   await p.waitForFunction(()=>!document.getElementById("body").inert);
 };
 await enter("author");
 await summary("Curriculum coverage").click();
 await p.getByLabel("Find an outcome or lesson").fill("zzzzzzz");
 await p.getByText("No matching outcomes.").waitFor();
 await summary("Edit lesson and teaching materials").click();
 await summary("Review draft and prepare").click();
 await button("Prepare activity").click();
 await button("Insert into unsaved activity").click();
 assert.match(await p.getByLabel("Activity",{exact:true}).first().inputValue(),/Work in pairs/);
 await act("reviewer","review",{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
 await act("registrar","enrol",{route:"private",consent:"a",eligibility:"b",supportReview:"c",tutorCheck:"d"});
 await enter("finance");
 await summary("Record approved budget").click();
 const f=p.locator("form").filter({has:p.locator('[name="authority"]')});
 const amount=f.locator('[name="minor"]');
 await amount.fill("140,999");assert.equal(await amount.evaluate(x=>x.checkValidity()),false);
 await amount.fill("140,09");
 for(const k of ["authority","provider","offer","period","reason"])await f.locator('[name="'+k+'"]').fill("synthetic");
 await submit(f.locator("button"));
 assert.equal((await (await call("finance")).json()).view.budget,14009);
 await enter("tutor");
 await summary("Classroom check").click();
 await p.locator(".roomCheck input").first().check();
 await p.getByText("1 / 6 checks confirmed").waitFor();
 await button("Reset checks").click();
 await p.getByText("0 / 6 checks confirmed").waitFor();
 await button("Inbox").click();
 await button("New message").click();
 const compose=p.locator("form").filter({has:p.locator("select[name=to]")});
 await compose.locator("select").selectOption("learner");
 await compose.locator("textarea").fill("Please check your timetable");
 await submit(compose.locator("button"));
 await enter("learner");
 await button("Inbox (1)").click();
 await submit(button("Mark read"));
 await summary("Reply").click();
 await p.getByLabel("Private reply").fill("Timetable checked");
 await submit(button("Send to tutor"));
 assert.equal((await (await call("tutor")).json()).view.notifications.at(-1).text,"Timetable checked");
 await summary("Progression and support").click();
 await summary("Request employment support").click();
 const support=p.locator('form').filter({has:button("Request employment support")});
 await support.locator("input").fill("fixture");
 await support.locator("textarea").fill("Request assistance");
 await submit(button("Request employment support"));
 await enter("registrar");
 await summary("Progression and support").click();
 await summary("Record next step · Profile reviewed").waitFor();
 assert.deepEqual(errors,[]);
});
