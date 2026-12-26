import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import assert from "node:assert/strict";
import { delivery, httpService } from "./private-service.mjs";
import { rehearsalStaff } from "./operations.mjs";
const path = mkdtempSync(tmpdir() + "/desk-"),
  tenant = randomUUID(),
  id = randomUUID();
const staff = Object.fromEntries(
  Object.keys(rehearsalStaff).map((role) => [role, randomUUID()]),
);
const availability = {verified:true, from:Date.now()-60000, until:Date.now()+86400000};
const svc = delivery(
  {
    org: "skillfinch",
    tenant,
    auth: "https://test.invalid",
    publicKey: "sb_publishable_synthetic",
    path: path + "/db",
    planning:{
      availability:{[staff.tutor]:[availability]},
      rooms:[{...availability,id:"one",capacity:10,modes:["live"]}]
    },
    runs: {
      [id]: {
        seats: 8, plan: "uknumbers",
        market: "UK",
        staff,
        registration: randomUUID(),
      },
    },
  },
  async (url, req) => {
    const role = req.headers.Authorization.split(".")[2];
    return Response.json({
      id: staff[role],
      factors: [{ status: "verified" }],
      app_metadata: {
        academic_delivery: { skillfinch: { role, tenant, active: true } },
      },
    });
  },
);
const server = httpService(svc);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const token = (role) =>
  "Bearer test." +
  Buffer.from(
    JSON.stringify({
      sub: staff[role],
      aal: "aal2",
      exp: Date.now() / 1000 + 3600,
    }),
  ).toString("base64url") +
  "." +
  role;
let revision = 0;
async function act(role, action, payload) {
  const r = await svc.handle({
    method: "POST",
    path: "/runs/" + id + "/decisions",
    headers: { authorization: token(role) },
    body: JSON.stringify({
      request: randomUUID(),
      action,
      revision: revision++,
      payload: { ...payload, reason: "Private review" },
    }),
  });
  assert.equal(r.status, 200);
}
try {
  await act("author", "draft");
  {
    const page = await browser.newPage({
      viewport: { width: 360, height: 780 },
    });
    page.setDefaultTimeout(10000);
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(root + "/")
        ? r.continue()
        : r.abort(),
    );
    await page.addInitScript(
      (s) => localStorage.setItem("sb-test-auth-token", JSON.stringify(s)),
      {
        access_token: token("author").slice(7),
        refresh_token: "fake",
        expires_at: Date.now() / 1000 + 3600,
        user: { id: staff.author },
      },
    );
    await page.addInitScript(()=>{
      Object.defineProperty(window,"LanguageModel",{configurable:true,value:{
        availability:async()=>"available",
        create:async()=>({prompt:async text=>{
          if (text.includes("InstructorOnlyFixture")) throw Error("Private notes");
          return new Promise(resolve=>window.finishDraft=()=>resolve("Compare the two examples using the supplied lesson evidence."));
        },destroy(){delete window.finishDraft}})
      }});
    });
    await page.goto(root);
    await page.getByText("Up to date").waitFor();
    await page.getByText("Activity review · 2 repeats").click();
    await page.getByRole("button",{name:"Edit lesson 1"}).press("Enter");
    assert.ok(await page.locator("[data-activity]").evaluate(e=>document.activeElement===e));
    await page.getByText("Review draft and prepare an activity").click();
    const generate=page.getByText("Prepare on-device draft",{exact:true});
    await generate.click();
    await page.waitForFunction(()=>Boolean(window.finishDraft));
    await page.getByLabel("Draft language").selectOption("Urdu");
    await page.evaluate(()=>window.finishDraft());
    await page.waitForFunction(()=>!window.finishDraft);
    assert.equal(await page.getByText("Insert into unsaved activity").count(),0);
    await page.getByLabel("On-device draft type").selectOption("narration");
    await generate.click();
    await page.waitForFunction(()=>Boolean(window.finishDraft));
    await page.evaluate(()=>window.finishDraft());
    await page.getByText("Insert into unsaved narration",{exact:true}).waitFor();
    await page.getByLabel("Practice task").selectOption({index:1});
    await page.getByText("Prepare activity",{exact:true}).click();
    page.once("dialog", d=>d.accept());
    await page.getByText("Insert into unsaved activity").click();
    assert.match(await page.locator("[data-activity]").inputValue(),/deliberate mistake/);
    page.once("dialog", d=>d.dismiss());
    await page.getByRole("button",{name:"Edit lesson 2"}).click();
    assert.equal(await page.getByLabel("Choose lesson").inputValue(),"0");
    await page
      .getByLabel("Title", { exact: true })
      .first()
      .fill("Revised workshop");
    await page.getByLabel("Revision note").fill("New tutor edition");
    await page.getByText("Save lesson revision").click();
    await page
      .getByText("Revised workshop", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    await page.getByText("Activity review · 1 repeat",{exact:true}).waitFor();
    await page.getByText("Changed lessons · 1").click();
    await page.getByText("title · activity",{exact:true}).waitFor();
    revision++;
    await page.close();
    console.log("Mobile author revision passed");
  }
  await act("reviewer", "review", {
    rights: "R",
    accuracy: "A",
    assessment: "B",
    accessibility: "C",
    mapping: "D",
  });
  await act("registrar", "enrol", {
    route: "private",
    consent: "C",
    eligibility: "A",
    supportReview: "S",
    tutorCheck: "T",
  });
  await act("finance", "budget", {
    minor: 1200,
    currency: "GBP",
    authority: "reviewed",
  });
  await act("tutor", "session", {
    lesson: 1,
    start: 1700000000000,
    room: "one",
    mode: "recorded",
  });
  for (const width of [360, 390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(root + "/")
        ? route.continue()
        : route.abort(),
    );
    await page.addInitScript(
      (session) =>
        localStorage.setItem("sb-test-auth-token", JSON.stringify(session)),
      {
        access_token: token("learner").slice(7),
        refresh_token: "fake",
        expires_at: Date.now() / 1000 + 3600,
        user: { id: staff.learner },
      },
    );
    await page.goto(root);
    await page.getByText("Up to date").waitFor();
    await page.getByRole("button", { name: "Next slide" }).focus();
    await page.keyboard.press("Enter");
    await page
      .getByText(
        "Slide " + (2 + [360, 390, 768, 1440].indexOf(width)) + " of 6",
        { exact: false },
      )
      .waitFor();
    await page.reload();
    await page
      .getByText(
        "Slide " + (2 + [360, 390, 768, 1440].indexOf(width)) + " of 6",
        { exact: false },
      )
      .waitFor();
    await page.locator("summary").filter({hasText:"Submit coursework"}).click();
    assert.equal(await page.getByText("Record approved budget").count(), 0);
    for (const size of ["100%", "200%"]) {
      await page.evaluate(
        (size) => (document.documentElement.style.fontSize = size),
        size,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    if (width === 1440) {
      const download = page.waitForEvent("download");
      await page.getByText("Download my xAPI activity").click();
      assert.equal((await download).suggestedFilename(), "my-activity.json");
      await page.getByText("Up to date").waitFor();
      page.on("dialog", (d) => d.accept());
      await page.getByText("Practice assessment", { exact: true }).click();
      await page.getByText("Begin timed practice").click();
      await page.locator("fieldset button[aria-pressed]").first().click();
      await page.locator("button[aria-pressed=true]").first().waitFor();
      await page.getByText("Submit practice").click();
      await page
        .getByText(/Result ·/)
        .first()
        .waitFor();
      await page.getByText("Practise missed topics").click();
      await page.getByText(/Topics left to practise/).waitFor();
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "keyboard, resume and zoom passed");
  }
  for (const role of Object.keys(staff)) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 840 }, timezoneId:"Europe/London",
    });
    page.setDefaultTimeout(10000);
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(root + "/")
        ? r.continue()
        : r.abort(),
    );
    await page.addInitScript(
      (s) => localStorage.setItem("sb-test-auth-token", JSON.stringify(s)),
      {
        access_token: token(role).slice(7),
        refresh_token: "fake",
        expires_at: Date.now() / 1000 + 3600,
        user: { id: staff[role] },
      },
    );
    await page.goto(root);
    await page.getByText("Up to date").waitFor();
    assert.equal(await page.locator("#role").innerText(), role);
    assert.equal(
      await page
        .getByText("Record payment evidence", { exact: true })
        .first()
        .isVisible(),
      role === "finance",
    );
    assert.equal(
      (await page.locator("input[name=lesson]").count()) > 0,
      role === "tutor",
    );
    assert.equal(await page.locator("summary").filter({hasText:/Finance review ·/}).count(),
      ["director", "finance"].includes(role) ? 1 : 0);
    assert.equal(await page.locator("summary").filter({hasText:/Practice activity · Submitted/}).count(),
      ["director", "assessor", "moderator"].includes(role) ? 1 : 0);
    if (role === "reviewer") {
      const download = page.waitForEvent("download");
      await page.getByText("SCORM 2004 · whole course").click();
      assert.equal((await download).suggestedFilename(), "series.zip");
      await page.getByText("Up to date").waitFor();
    }
    if (role === "tutor") {
      page.on("dialog", (d) => d.accept());
      await page.getByText("Schedule lesson",{exact:true}).filter({visible:true}).first().click();
      const schedule=page.locator("form").filter({has:page.locator("[name=repeat]")});
      await schedule.getByRole("button",{name:/^Use /}).first().click();
      assert.equal(await schedule.locator("[name=lesson]").inputValue(),"2");
      assert.equal(await schedule.locator("[name=room]").inputValue(),"one");
      await schedule.locator("[name=repeat]").fill("3");
      assert.match(await schedule.locator("output").textContent(),/exceeds/);
      await schedule.locator("[name=repeat]").fill("2");
      assert.match(await schedule.locator("output").textContent(),/Lesson 3/);
      await schedule.locator("[name=start]").fill("2027-03-21T01:30");
      assert.match(await schedule.locator("output").textContent(),/clock change/);
      await schedule.getByRole("button",{name:/^Use /}).first().click();
      await schedule.locator("[name=lesson]").fill("1");
      assert.match(await schedule.locator("output").textContent(),/already scheduled/);
      await page.getByText("Handwriting and notes",{exact:true}).click();
      const pad=page.locator(".writingPad");
      const before=await pad.evaluate(el=>el.toDataURL());
      await pad.click({position:{x:20,y:20}});
      assert.notEqual(await pad.evaluate(el=>el.toDataURL()),before);
      await page.getByRole("button",{name:"Undo",exact:true}).click();
      assert.equal(await pad.evaluate(el=>el.toDataURL()),before);
      await page.locator("summary").filter({hasText:"Confirm attendance"}).click();
      const form = page
        .locator("form")
        .filter({ has: page.locator("[name=evidence]") });
      await form.locator("[name=lesson]").fill("1");
      await form.locator("[name=evidence]").fill("fixture");
      await form.locator("[name=reason]").fill("Verified test attendance");
      await form.locator("button").click();
      await page.getByText("1 of 3 attendances confirmed").waitFor();
    }
    await page.route("**/runs", (r) => r.fulfill({ status: 403, body: "{}" }));
    await page.getByRole("button", { name: "Refresh" }).click();
    await page.getByText(/Request unavailable/).waitFor();
    assert.equal(await page.locator("#body").innerText(), "");
    await page.close();
    console.log(role, "role and revoked access passed");
  }
} finally {
  await browser.close();
  server.close();
  await once(server, "close");
  rmSync(path, { recursive: true, force: true });
}
