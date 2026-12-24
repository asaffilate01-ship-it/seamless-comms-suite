import { chromium } from "playwright";
import assert from "node:assert/strict";
import { catalog } from "../catalog.js";
import { packCourse } from "./pack.mjs";
import { runtime } from "./runtime.mjs";
import JSZip from "jszip";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const width of [360, 768, 1440])
    for (const modern of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const c = structuredClone(catalog.skillfinch);
      c.title = "A & B </script>";
      c.classes = c.classes.slice(0, 1);
      c.weeks = c.frequency = 1;
      c.outcomes = c.outcomes.slice(0, 1);
      const slides = c.classes[0].content.slides;
      Object.assign(slides[0], { kind: "sequence", body: "First\nSecond" });
      Object.assign(slides[1], {
        kind: "decision",
        body: "Stop | Review\nProceed | Reconsider",
      });
      const zip = await JSZip.loadAsync(
        await packCourse(c, modern ? "scorm2004" : "scorm12"),
      );
      const xml = await zip.file("imsmanifest.xml").async("string");
      assert(
        await page.evaluate((xml) => {
          const doc = new DOMParser().parseFromString(xml, "application/xml");
          return (
            doc.querySelector("resource")?.getAttribute("href") ===
              "index.html" && !doc.querySelector("parsererror")
          );
        }, xml),
      );
      const html = await zip.file("index.html").async("string");
      const load = async () => {
        await page.evaluate(
          ({ modern, fn }) => {
            window[modern ? "API_1484_11" : "API"] = eval("(" + fn + ")")(
              modern,
              window.saved,
              (s) => {
                window.saved = s;
                return true;
              },
            );
          },
          { modern, fn: runtime.toString() },
        );
        await page.setContent(html);
      };
      await load();
      assert.deepEqual(errors, []);
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await page.locator("#body button").nth(1).click();
      assert.equal(await page.innerText("#body output"), "Correct order");
      await page.click("#next");
      await page.locator("#body button").first().click();
      assert.equal(await page.innerText("#body output"), " Review".trim());
      const snapshot = await page.evaluate(() => {
        window.dispatchEvent(new Event("pagehide"));
        return window.saved;
      });
      await page.goto("about:blank");
      await page.evaluate((s) => (window.saved = s), snapshot);
      await load();
      assert.match(await page.innerText("#counter"), /2 \/ 6/);
      for (let i = 2; i < 6; i++) await page.click("#next");
      await page.getByText("Confirm session review", { exact: true }).click();
      const result = await page.evaluate(() => window.saved);
      assert.equal(
        result[modern ? "cmi.completion_status" : "cmi.core.lesson_status"],
        "completed",
      );
      assert.deepEqual(errors, []);
      console.log(
        width,
        modern ? "2004" : "1.2",
        "XML, interactions, resume and completion passed",
      );
      await page.close();
    }
} finally {
  await browser.close();
}
