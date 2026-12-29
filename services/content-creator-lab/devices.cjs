const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const { hosted } = await import("./hosted.js");
  const server = hosted(
    {
      OQ_AUTH_URL: "https://example.invalid",
      OQ_AUTH_PUBLIC_KEY: "sb_publishable_mock",
      OQ_STUDIO_GRANTS: '{"staff":["unipathway","traindirekt","lessonahead"]}',
    },
    async (p) =>
      Response.json(
        p.includes("/rpc/is_platform_admin")
          ? true
          : {
              id: "staff",
              factors: [{ factor_type: "totp", status: "verified" }],
            },
      ),
  );
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [768, 1024],
      [1440, 920],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
      });
      page.setDefaultTimeout(3000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const jwt =
        "a." +
        Buffer.from(
          JSON.stringify({
            sub: "staff",
            aal: "aal2",
            exp: Date.now() / 1000 + 600,
          }),
        ).toString("base64url") +
        ".c";
      await page.route("**/auth.js", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body:
            "window.supabase={SupabaseClient:true,createClient:()=>({auth:{signInWithPassword:async()=>({}),mfa:{listFactors:async()=>({data:{totp:[{id:'test'}]}}),challengeAndVerify:async()=>({})},getSession:async()=>({data:{session:{access_token:'" +
            jwt +
            "'}}})}})}",
        }),
      );
      await page.goto("http://127.0.0.1:" + server.address().port);
      await page.waitForFunction(
        () => document.getElementById("credentials").onsubmit != null,
      );
      await page.evaluate(async () => {
        const { SupabaseClient } = window.supabase;
        if (!SupabaseClient) throw Error("missing browser sdk");
      });
      console.log(
        width,
        "auth rendered",
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await page.fill("[name=email]", "mock@example.invalid");
      await page.fill("[name=password]", "test");
      assert.equal(await page.locator("#sso").isVisible(), false);
      await page.press("[name=password]", "Enter");
      await page.fill("[name=otp]", "123456");
      await page.click("#challenge button.primary");
      await page.waitForSelector("#editor h2");
      await page.click("#operations button");
      if (width === 360) {
        await page.selectOption("#operations select[name=plan]", "cloudops");
        await page.fill(
          "#operations textarea[name=reason]",
          "Synthetic case only",
        );
        await page.click("#operations form button");
      }
      await page.waitForSelector("#operations [aria-current=step]");
      await page.selectOption(
        '#operations [aria-label="Synthetic role"]',
        "reviewer",
      );
      await page.waitForSelector("#operations [name=rights]");
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      const series = page.waitForEvent("download");
      await page.click("#scorm2004Series");
      await page.setInputFiles("#inspectZip", await (await series).path());
      await page.waitForFunction(() =>
        document.querySelector("#inspection").textContent.includes("10 launch"),
      );

      await page.click("#resumePractice");
      await page.getByText("Start new practice", { exact: true }).click();
      await page.locator("#practice input").first().check();
      await page.click("#resumePractice");
      assert.equal(await page.locator("#practice input:checked").count(), 1);
      page.once("dialog", (d) => d.accept());
      await page.getByText("Submit practice", { exact: true }).click();
      await page.waitForSelector("#practice h3");
      const zipDownload = page.waitForEvent("download");
      await page.click("#scorm2004");
      const zip = await zipDownload;
      await page.setInputFiles("#inspectZip", await zip.path());
      await page.waitForFunction(() =>
        document.getElementById("inspection").textContent.includes("1 launch"),
      );
      await page.setInputFiles("#inspectZip", {
        name: "invalid.zip",
        mimeType: "application/zip",
        buffer: Buffer.from("bad"),
      });
      await page.waitForFunction(() =>
        document.getElementById("inspection").textContent.includes("Unable"),
      );
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await page.locator("#editor details summary").first().focus();
      await page.keyboard.press("Enter");
      await page
        .locator("#editor details")
        .first()
        .locator("textarea")
        .last()
        .fill("11");
      await page.click("[data-job=practice]");
      assert.match(
        await page.innerText("#editor details article"),
        /Exact match/,
      );
      await page.locator("#work>details:last-of-type summary").click();
      await page.locator("canvas").tap();
      assert.match(
        await page.innerText("#work>details:last-of-type [role=status]"),
        /touch/,
      );
      await page.click("#present");
      await page.keyboard.press("ArrowRight");
      assert.match(await page.innerText("#stage"), /2 \/ 6/);
      await page.click("[data-pen]");
      await page.locator("dialog canvas").tap();
      await page.click("[data-quiz]");
      await page.click("[data-close]");
      assert.equal(errors.length, 0);
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await page.getByText("Hybrid curriculum and syllabus revisions").click();
      await page.selectOption("#packs", "accounts");
      await page.click("#pilot");
      await page.waitForFunction(() =>
        document.getElementById("title").value.startsWith("Bookkeeping"),
      );
      assert.equal(await page.locator("#lesson option").count(), 4);
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      const outcome = page.waitForEvent("download");
      await page.click("#manifest");
      const map = JSON.parse(
        require("node:fs").readFileSync(await (await outcome).path(), "utf8"),
      );
      map.version = "v2";
      map.outcomes[1].objective = "Explain supplier invoices";
      await page.setInputFiles("#compare", {
        name: "next.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(map)),
      });
      await page.waitForFunction(
        () => !document.getElementById("fork").disabled,
      );
      assert.match(await page.innerText("#impact"), /Update · invoice/);
      page.on("dialog", (d) => d.accept());
      await page.click("#fork");
      await page.waitForFunction(() =>
        document.getElementById("schedule").textContent.includes("v2"),
      );
      await page.selectOption("#packs", "year");
      await page.click("#pilot");
      await page.waitForFunction(
        () => document.getElementById("lesson").options.length === 48,
      );
      assert.equal(errors.length, 0);
      await page.locator("#sessionPanel > summary").click();
      await page.fill(
        "#meeting",
        "https://teams.microsoft.com.invalid/meet/123",
      );
      assert.equal(await page.isVisible("#join"), false);
      await page.fill(
        "#meeting",
        "https://teams.microsoft.com/meet/123?p=synthetic",
      );
      assert(await page.isVisible("#join"));
      await page.fill("#sessionDate", "2027-01-04");
      await page.fill("#online", "12");
      await page.fill("#inRoom", "8");
      const receipt = page.waitForEvent("download");
      await page.click("#logSession");
      const raw = require("node:fs").readFileSync(
        await (await receipt).path(),
        "utf8",
      );
      assert.equal(JSON.parse(raw).online, 12);
      assert(!raw.includes("synthetic"));
      await page.selectOption("#org", "lessonahead");
      await page.waitForFunction(
        () =>
          document.getElementById("title").value ===
          "Driving lesson reflection",
      );
      assert.equal(await page.inputValue("#meeting"), "");
      assert.equal(await page.inputValue("#online"), "");
      assert.equal(await page.isVisible("#join"), false);
      let approvals = 0;
      await page.route("**/availability", (r) =>
        r.fulfill({ json: { configured: true } }),
      );
      await page.route("**/api/education/v1", (r) => {
        const action = r.request().postDataJSON().action;
        if (action === "approve") approvals++;
        return r.fulfill({
          json: action === "save" ? { id: "draft", revision: 1 } : [],
        });
      });
      await page.selectOption("#org", "traindirekt");
      await page.waitForFunction(
        () => document.getElementById("title").value === "IT-Grundlagen",
      );
      const down = page.waitForEvent("download");
      await page.click("#pptx");
      assert((await down).suggestedFilename().endsWith("pptx"));
      if (!(await page.isVisible("#upload")))
        await page.getByText("Omniqora cloud library and review").click();
      await page.click("#upload");
      await page.waitForFunction(() =>
        document
          .getElementById("cloudState")
          .textContent.includes("Saved revision"),
      );
      await page.fill("#title", "Local change");
      await page.click("#save");
      await page.click("#approve");
      assert.match(await page.innerText("#status"), /unchanged cloud revision/);
      assert.equal(approvals, 0);
      await page.selectOption(
        '[aria-label="Learning interaction"]',
        "flashcard",
      );
      await page.click("#upload");
      assert.match(await page.innerText("#status"), /Interactive slides require a separate export/);
      if (!(await page.isVisible("#slideCount")))
        await page
          .getByText("Hybrid curriculum and syllabus revisions")
          .click();
      await page.fill("#slideCount", "7");
      await page.click("#resizeSlides");
      assert.equal(
        await page.locator("#editor button[aria-pressed]").count(),
        7,
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    server.close();
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
