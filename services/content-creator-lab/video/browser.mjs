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
    COMPASS_URL: "https://example.invalid",
    COMPASS_PUBLIC_KEY: "sb_publishable_example",
    STUDIO_GRANTS: JSON.stringify({ staff: Object.keys(schools) }),
    OQ_VIDEO_DB: join(dir, "tracks"),
  },
  async (path) =>
    Response.json(
      path.includes("roles")
        ? [{ role: "admin" }]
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
        await p.locator("#experiment button").first().click();
        assert.ok(
          (await p.locator("#experiment").innerText()).includes(expected),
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
  assert.match(await h("results").innerText(), /demo1/);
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
