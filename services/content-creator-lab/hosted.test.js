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
