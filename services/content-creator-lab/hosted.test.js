import test from "node:test";
import assert from "node:assert/strict";
import { hosted } from "./hosted.js";
import { catalog } from "./catalog.js";
import { schools } from "./web/course.js";
test("All institution drafts + Omniqora MFA, role and scope", async (t) => {
  assert.deepEqual(Object.keys(catalog), Object.keys(schools));
  let admin = true,
    verified = true;
  const app = hosted(
    {
      OQ_AUTH_URL: "https://example.invalid",
      OQ_AUTH_PUBLIC_KEY: "sb_publishable_mock",
      OQ_STUDIO_GRANTS: JSON.stringify({ staff: ["skillfinch", "ilmvero"] }),
    },
    async (path) =>
      Response.json(
        path.includes("/rpc/is_platform_admin")
          ? admin
            ? true
            : []
          : {
              id: "staff",
              factors: verified
                ? [{ status: "verified", factor_type: "totp" }]
                : [],
            },
      ),
  );
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  const url = "http://127.0.0.1:" + app.address().port;
  const go = (org, aal = "aal2", action = "template", more = {}) =>
    fetch(url + "/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization:
          "Bearer a." +
          Buffer.from(
            JSON.stringify({ sub: "staff", aal, exp: Date.now() / 1000 + 100 }),
          ).toString("base64url") +
          ".c",
      },
      body: JSON.stringify({ org, ...more }),
    });
  assert.equal((await fetch(url + "/syllabus.txt")).status, 404);
  assert.equal((await go("skillfinch", "aal1")).status, 403);
  assert.equal((await go("aviation")).status, 403);
  assert.equal((await go("skillfinch")).status, 200);
  for(const format of ['interchange','xapi','cmi5']){
    const download=await go("skillfinch","aal2","file",{course:catalog.skillfinch,format})
    assert.equal(download.status,200)
    assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0,2).toString(),'PK')
    assert.equal((await go("skillfinch","aal2","file",{course:catalog.aviation,format})).status,403)
  }
  const air=(await (await go("skillfinch","aal2","pilots")).json()).filter(p=>p.id.startsWith("air"));
  assert.equal(air.length,4);
  for(const {id} of air){
    const p=await (await go("skillfinch","aal2","pilot",{id})).json();
    assert.equal(p.classes.length,5);
    assert.equal(p.school,schools.skillfinch);
    assert.equal((await go("aviation","aal2","pilot",{id})).status,403);
  }
  assert.equal(
    (
      await go("skillfinch", "aal2", "file", {
        format: "pptx",
        course: catalog.skillfinch,
        i: 0,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await go("skillfinch", "aal2", "file", {
        format: "pptx",
        course: catalog.aviation,
        i: 0,
      })
    ).status,
    403,
  );
  const preview = await go("ilmvero", "aal2", "file", { format:"ilmvero", course: catalog.ilmvero });
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).destination, "ilmvero");
  assert.notEqual((await go("skillfinch", "aal2", "file", { format:"ilmvero", course: catalog.skillfinch })).status, 200);
  verified = false;
  assert.equal((await go("skillfinch")).status, 403);
  verified = true;
  admin = false;
  assert.equal((await go("skillfinch")).status, 403);
});
test("Production proxy enforces matching grant and scope before sending to Omniqora",async t=>{
  let sends=0;
  const server=hosted({RENDER_SERVICE_ID:"srv-dcm5fbpksfps73cqgvvg",OQ_AUTH_URL:"https://omniqora.invalid",OQ_AUTH_PUBLIC_KEY:"sb_publishable_test",OQ_STUDIO_GRANTS:'{"staff":["skillfinch"]}'}, async (url,options)=>{
    if(url.endsWith('/user'))return Response.json({id:'staff',factors:[{status:'verified',factor_type:'totp'}]});
    if(url.endsWith('?mode=identity'))return Response.json({provider:'omniqora',url:'https://native.invalid',key:'sb_publishable_test'});
    if(JSON.parse(options.body).action==='access')return Response.json({subject:'staff',institutions:['skillfinch']});
    assert.equal(url,'https://omniqora.itechlounge.co.uk/api/education/v1');
    assert.equal(JSON.parse(options.body).institution,'skillfinch');
    assert.equal(options.redirect,'error');
    sends++;
    return Response.json([]);
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  t.after(()=>server.close());
  const go=(institution,aal='aal2')=>fetch('http://127.0.0.1:'+server.address().port+'/api/education/v1',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer x.'+Buffer.from(JSON.stringify({sub:'staff',aal,exp:Date.now()/1000+120})).toString('base64url')+'.x'},body:JSON.stringify({org:'skillfinch',institution,action:'list'})});
  assert.equal((await go('aviation')).status,403);
  assert.equal((await go('skillfinch','aal1')).status,403);
  assert.equal((await go('skillfinch')).status,200);
  assert.equal(sends,1);
});

import { createHash } from "node:crypto";
import { mkdtemp, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { windowsKit } from "./web/cut.js";

async function kitFixture(t, path, cloud = false, school = "skillfinch") {
  const grants = { staff: [school] };
  const app = hosted({
    OQ_AUTH_URL: "https://example.invalid",
    OQ_AUTH_PUBLIC_KEY: "sb_publishable_mock",
    OQ_STUDIO_GRANTS: JSON.stringify(grants),
    OQ_CUT_WINDOWS_ZIP: path,
    ...(cloud ? { RENDER_SERVICE_ID: "srv-dcm5fbpksfps73cqgvvg" } : {}),
  }, async (url, options) => {
    if (url.endsWith("?mode=identity"))
      return Response.json({provider:"omniqora",url:"https://example.invalid",key:"sb_publishable_mock"});
    const sub = JSON.parse(Buffer.from(options.headers.authorization.split(".")[1], "base64url")).sub;
    if (url.endsWith("/user"))
      return Response.json({id:sub, factors:[{status:"verified",factor_type:"totp"}]});
    if (url.endsWith("is_platform_admin")) return Response.json(sub === "staff");
    return Response.json({subject: sub, institutions: grants[sub] || []});
  });
  await new Promise(done => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  const url = "http://127.0.0.1:" + app.address().port + "/cut-windows";
  function request({org = "skillfinch", aal = "aal2", sub = "staff", extra = {}} = {}) {
    const claims = Buffer.from(JSON.stringify({ sub, aal, exp: Date.now()/1000+60 })).toString("base64url");
    return fetch(url, {
      method:"POST",
      headers:{"content-type":"application/json", ...(sub ? {authorization:"Bearer a."+claims+".b"} : {})},
      body:JSON.stringify({org, ...extra}),
    });
  }
  return {url, request};
}

for (const cloud of [false, true]) {
  test("Windows kit requires MFA and scoped staff access before checking availability, proxy="+cloud, async t => {
    const {url,request} = await kitFixture(t, undefined, cloud);
    assert.equal((await fetch(url)).status,404);
    assert.equal((await request({sub:null})).status,401);
    assert.equal((await request({sub:"other"})).status,403);
    assert.equal((await request({aal:"aal1"})).status,403);
    assert.equal((await request({org:"unipathway"})).status,403);
    assert.equal((await request({extra:{path:"ignored"}})).status,400);
    assert.equal((await request()).status,503);
  });
}

test("Windows kit rejects truncated and same-length substitutes without returning file data", async t => {
  const dir = await mkdtemp(join(tmpdir(),"cut-test-"));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const path = join(dir, "private-test.zip");
  const {request} = await kitFixture(t,path);
  await writeFile(path,"synthetic wrong release");
  assert.equal((await request()).status,503);
  await truncate(path,windowsKit.size);
  const response = await request();
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:"Windows kit unavailable"});
  assert.equal(response.headers.has("content-disposition"),false);
});

// Every institution gets only its own grant. Use the actual release when provisioned.
const kitPath = process.env.OQ_TEST_CUT_WINDOWS_ZIP;
const keys = Object.keys(schools);
for (const [index, org] of keys.entries()) {
  test("Windows kit scope and private attachment for " + org, async t => {
    const {request} = await kitFixture(t, kitPath, true, org);
    assert.equal((await request({org: keys[(index + 1) % keys.length]})).status,403);
    const response = await request({org});
    assert.equal(response.headers.get("cache-control"),"no-store, private");
    if (!kitPath) return assert.equal(response.status,503);
    assert.equal(response.status,200);
    assert.equal(response.headers.get("content-type"),"application/zip");
    assert.equal(response.headers.get("content-disposition"),'attachment; filename="'+windowsKit.name+'"');
    assert.equal(Number(response.headers.get("content-length")),windowsKit.size);
    const hash = createHash("sha256");
    for await (const chunk of response.body) hash.update(chunk);
    assert.equal(hash.digest("hex"),windowsKit.sha256);
  });
}
