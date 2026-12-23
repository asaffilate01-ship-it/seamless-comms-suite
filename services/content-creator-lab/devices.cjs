const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const { hosted } = await import("./hosted.js");
  const server = hosted(
    {
      COMPASS_URL: "https://example.invalid",
      COMPASS_PUBLIC_KEY: "sb_publishable_mock",
      STUDIO_GRANTS: '{"staff":["unipathway","traindirekt"]}',
    },
    async (p) =>
      Response.json(
        p.includes("/user_roles")
          ? [{ role: "admin" }]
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
      await page.click("#credentials button");
      await page.fill("[name=otp]", "123456");
      await page.click("#challenge button.primary");
      await page.waitForSelector("#editor h2");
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
      await page.selectOption("#org", "traindirekt");
      await page.waitForFunction(
        () => document.getElementById("title").value === "IT-Grundlagen",
      );
      const down = page.waitForEvent("download");
      await page.click("#pptx");
      assert((await down).suggestedFilename().endsWith("pptx"));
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
