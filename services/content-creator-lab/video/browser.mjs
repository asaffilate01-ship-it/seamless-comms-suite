import { chromium } from "playwright";
import { hosted } from "../hosted.js";
import { once } from "node:events";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { schools } from "../web/course.js";
const dir = mkdtempSync(join(tmpdir(), "studio-"));
const app = hosted(
  {
    OQ_AUTH_URL: "https://example.invalid",
    OQ_AUTH_PUBLIC_KEY: "sb_publishable_example",
    OQ_STUDIO_GRANTS: JSON.stringify({ staff: Object.keys(schools) }),
    OQ_VIDEO_DB: join(dir, "tracks"),
  },
  async (path) =>
    Response.json(
      path.includes("is_platform_admin")
        ? true
        : {
            id: "staff",
            factors: [{ status: "verified", factor_type: "totp" }],
          },
    ),
);
app.listen(0, "127.0.0.1");
await once(app, "listening");
const origin = "http://127.0.0.1:" + app.address().port;
const token =
  "a." +
  Buffer.from(
    JSON.stringify({ sub: "staff", aal: "aal2", exp: Date.now() / 1000 + 500 }),
  ).toString("base64url") +
  ".b";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(5000);
const h = (k) => page.locator('[data-k="' + k + '"]');
const click = (text) =>
  page.getByRole("button", { name: text, exact: true }).first().click();
const save = async (selector) => {
  const [f] = await Promise.all([
    page.waitForEvent("download"),
    page.locator(selector).click(),
  ]);
  return readFileSync(await f.path());
};
try {
  await page.route(origin + "/auth.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body:
        "window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:" +
        JSON.stringify(token) +
        "}}}),signInWithPassword:async()=>({data:{}}),mfa:{listFactors:async()=>({data:{totp:[{id:1}]}}),challengeAndVerify:async()=>({data:{}})}}})}",
    }),
  );
  await page.goto(origin);
  for (const id of ["credentials", "challenge"]) {
    await page.locator("#" + id).waitFor();
    await page
      .locator("#" + id)
      .evaluate((f) =>
        f.dispatchEvent(new Event("submit", { cancelable: true })),
      );
  }
  await page.locator("#work").waitFor();
  page.on("dialog", (d) => d.accept());
  for (const org of Object.keys(schools)) {
    await page.selectOption("#org", org);
    await page.waitForFunction(
      (t) =>
        document.querySelector("#brand").textContent === t &&
        !document.body.inert,
      schools[org],
    );
    await page.locator("#videoStudio summary").first().click();
    assert.equal(await h("title").inputValue(), "");
    if(org==="skillfinch"){
      await h("cut-tool").locator("..").locator("summary").first().click();
      const bytes=await save('[data-k="cut-tool"]');
      assert.equal(bytes.subarray(0,2).toString(),"PK");
      await h("permit").check();
      await h("rights").fill("Synthetic fixture");
      await h("files").setInputFiles({name:"long.json",mimeType:"application/json",
        buffer:Buffer.from(JSON.stringify([0,600,49579].map((at,i)=>({at,kind:"caption",text:["storage types","teacher training","finance costs"][i]}))))});
      await h("cut-plan").click();
      const data=JSON.parse(await save('[data-k="cut-preview"] button'));
      assert.equal(data.lastCue,49579);
      assert.equal(data.org,org);
      assert.equal(data.chapters.length,3);
      assert(!("cues" in data));
      await h("sources").getByText("Remove").click();
      assert.equal(await h("cut-preview").innerText(),"");
    }
    await h("pilot").click();
    assert.equal(await page.locator("#lesson option").count(), 3);
    const course = JSON.parse(await save("#save"));
    assert.equal(course.school, schools[org]);
    assert.equal(course.code, org + "-01");
    if (org === "skillfinch") {
      const html = (await save("#html")).toString();
      const p = await browser.newPage();
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(2500);
      await p.setContent(html);
      for (const [i, expected] of ["urgent", "recall 0.67", "Tie"].entries()) {
        await p.selectOption("#classes", { index: i });
        await p
          .locator("#experiment select")
          .selectOption({ label: ["urgent", "no", "tie"][i] });
        await p.locator("#experiment button").first().click();
        assert.ok(
          (await p.locator("#experiment").innerText()).includes(expected),
        );
        assert.match(
          await p.locator("#experiment").innerText(),
          /Practice 1\/1/,
        );
        await p.locator("#experiment button").last().click();
        assert.ok((await p.locator("#work").inputValue()).includes(expected));
      }
      await p.close();
    }
  }
  for (const [k, v] of Object.entries({
    rights: "Synthetic",
    board: "Test",
    level: "One",
    version: "2",
    reference: "Test syllabus",
    title: "Three videos",
    goals: "Sales rate",
  }))
    await h(k).fill(v);
  await h("permit").check();
  await page
    .getByText("Course factory · bulk resources", { exact: true })
    .click();
  await h("queue").fill("https://youtu.be/Jzps8q2es7c");
  await h("batch").click();
  await page.waitForFunction(() => !document.body.inert);
  assert.match(await h("progress").innerText(), /1 unavailable/);
  await page.route(origin + "/video-discover", (r) =>
    r.fulfill({
      json: { links: ["https://www.youtube.com/watch?v=Jzps8q2es7c"] },
    }),
  );
  await h("collection").fill("https://youtube.com/@demo");
  await h("discover").click();
  await page.waitForFunction(() => !document.body.inert);
  assert.match(await h("progress").innerText(), /1 distinct/);
  await page.route(origin + "/video-captions", (r) =>
    r.fulfill({
      json: {
        url: r.request().postDataJSON().url,
        vtt: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nExample sales rate",
      },
    }),
  );
  await h("batch").click();
  await page.waitForFunction(() => !document.body.inert);
  assert.match(await h("progress").innerText(), /1 added/);
  await h("sources")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await h("files").setInputFiles(
    [1, 2, 3].map((i) => ({
      name: "demo" + i + ".vtt",
      mimeType: "text/vtt",
      buffer: Buffer.from(
        "WEBVTT\n\n00:02:10.000 --> 00:02:15.000\nSales rate " +
          i +
          "% private-source",
      ),
    })),
  );
  await click("Store privately");
  await page.getByText("My institution library", { exact: true }).click();
  await click("Find recordings");
  await page.waitForFunction(() => !document.body.inert);
  assert.match(await h("results").innerText(), /demo1/);
  await h("results").locator("textarea").fill("Compare two examples");
  await click("Save teaching note");
  await h("term").fill("two examples");
  await click("Find recordings");
  await page.waitForFunction(() => !document.body.inert);
  assert.equal(
    await h("results").locator("textarea").inputValue(),
    "Compare two examples",
  );
  await h("compare").click();
  await h("map").locator("summary").click();
  assert.match(await h("map").innerText(), /Compare figures/);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  for (const [i, v] of [
    "staff-decision-999",
    "Check the offered rate",
    "Example calculation",
    "Which rate?",
    "private-key-999",
  ].entries())
    await h("map").locator("textarea").nth(i).fill(v);
  await click("Use my writing");
  const report = await save("[data-k=export]");
  await h("diff").setInputFiles({
    name: "earlier.json",
    mimeType: "application/json",
    buffer: report,
  });
  await page.waitForFunction(() => !document.body.inert);
  assert.match(await h("changes").innerText(), /0 changes/);
  await h("restore").setInputFiles({
    name: "staff.json",
    mimeType: "application/json",
    buffer: report,
  });
  await page.waitForFunction(() => !document.body.inert);
  await h("create").click();
  const raw = await save("#save");
  assert.match(raw.toString(), /staff-decision-999/);
  const visible = (await save("#html")).toString();
  assert.match(visible, /Example calculation/);
  assert.doesNotMatch(
    visible,
    /private-key-999|staff-decision-999|private-source/,
  );
  for (const id of [
    "#epub",
    "#learnerBundle",
    "#staffBundle",
    "#pptx",
    "#class",
    "#workbook",
    "#guide",
    "#paper",
    "#key",
    "#scorm12",
    "#scorm2004",
    "#scorm2004Series",
  ])
    assert.equal((await save(id)).subarray(0, 2).toString(), "PK");
  assert.deepEqual(errors, []);
  console.log(
    "Studio UI, ten destinations, three offline labs, private evidence, quizzes, documents and SCORM passed",
  );
} catch (e) {
  console.error(errors, await page.locator("#status").textContent());
  throw e;
} finally {
  await browser.close();
  app.close();
  rmSync(dir, { force: true, recursive: true });
}
