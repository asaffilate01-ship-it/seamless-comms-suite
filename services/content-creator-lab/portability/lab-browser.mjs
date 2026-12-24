import { catalog } from "../catalog.js";
import { chromium } from "playwright";
import { lab } from "./local-lab.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir = await mkdtemp(join(tmpdir(), "oq-learning-"));
const database = join(dir, "practice.sqlite");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
let server;
try {
  for (const org of Object.keys(catalog))
    for (const edition of ["scorm12", "scorm2004"]) {
      const launch = () => lab({ org, edition, database });
      server = await launch();
      const page = await browser.newPage({
        viewport: { width: 360, height: 810 },
      });
      page.setDefaultTimeout(3000);
      const errors = [];
      page.on("pageerror", (x) => errors.push(x.message));
      await page.goto(server.url);
      assert.equal(
        (await fetch(new URL("/progress", server.url), { method: "POST" }))
          .status,
        403,
      );
      const log = async () =>
        await (await fetch(server.url + "/statements")).json();
      assert.equal((await log()).length, 1);
      const stale = await browser.newPage();
      await stale.goto(server.url);
      await page.click("#next");
      await stale.click("#next");
      assert.match(
        await stale.locator("header+output").innerText(),
        /could not|nicht gespeichert/,
      );
      await stale.close();
      assert.equal((await log()).length, 2);
      await page.close();
      await server.close();
      server = await launch();
      const next = await browser.newPage();
      await next.goto(server.url);
      assert.match(await next.innerText("#counter"), /2 \/ 6/);
      const count = await next.locator("#classes option").count();
      for (let i = 0; i < count; i++) {
        if (i) await next.selectOption("#classes", { index: i });
        await next.evaluate(() => {
          const b = document.getElementById("next");
          for (let n = 0; n < 6 && !b.disabled; n++) b.click();
        });
        await next.locator("#save + button").click({ timeout: 3000 });
      }
      const events = await log();
      assert.equal(events.filter((e) => e.result.completion).length, 1);
      assert(events.at(-1).verb.id.endsWith("/completed"));
      assert.equal(new Set(events.map((x) => x.context.registration)).size, 1);
      assert.deepEqual(errors, []);
      console.log(
        org,
        edition,
        events.length,
        "restart, conflict, completion and xAPI journal passed",
      );
      await next.close();
      await server.close();
      server = null;
    }
} finally {
  await browser.close();
  if (server) await server.close();
  await rm(dir, { recursive: true, force: true });
}
