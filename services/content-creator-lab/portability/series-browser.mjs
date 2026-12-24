// Exercise each generated SCO in an independent API context. Does not emulate an LMS sequencing engine.
// Only run with locally generated, reviewed first-party files. Never supply a downloaded archive or user input.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { catalog } from "../catalog.js";
import { sequencePackage } from "./pack.mjs";
import { runtime } from "./runtime.mjs";
import JSZip from "jszip";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2];
const courses = root
  ? JSON.parse(readFileSync(join(root, "index.json"), "utf8"))
  : Object.entries(catalog).map(([org, c]) => ({ org, rows: c.classes }));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
let passed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 850 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const { org, rows, folder } of courses) {
    const bytes = root
      ? readFileSync(join(root, "Staff", folder, "series2004.zip"))
      : await sequencePackage(catalog[org]);
    const archive = await JSZip.loadAsync(bytes, { checkCRC32: true });
    const manifest = await archive.file("imsmanifest.xml").async("string");
    const order = await page.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      if (doc.querySelector("parsererror")) throw Error("Manifest");
      const paths = new Map(
        Array.from(doc.querySelectorAll("resource"), (x) => [
          x.getAttribute("identifier"),
          x.getAttribute("href"),
        ]),
      );
      return Array.from(doc.querySelectorAll("item"), (x) =>
        paths.get(x.getAttribute("identifierref")),
      );
    }, manifest);
    assert.equal(order.length, rows.length);
    for (const [index, filename] of order.entries()) {
      assert.equal(filename, "S" + (index + 1) + ".html");
      const html = await archive.file(filename).async("string");
      const open = async (snapshot) => {
        await page.goto("about:blank");
        await page.evaluate(
          ({ fn, snapshot }) => {
            window.API_1484_11 = eval("(" + fn + ")")(true, snapshot, (v) => {
              window.saved = v;
              return true;
            });
          },
          { fn: runtime.toString(), snapshot },
        );
        await page.setContent(html);
        assert.equal(await page.locator("#classes option").count(), 1);
        assert.deepEqual(errors, []);
      };
      await open({});
      const state = await page.evaluate(() => {
        document.getElementById("next").click();
        return window.saved;
      });
      assert.equal(state["cmi.location"], "0.1");
      assert.equal(state["cmi.completion_status"], "incomplete");
      if (index === 0) {
        await open(state);
        assert.match(await page.innerText("#counter"), /2 \/ [0-9]+/);
      }
      const result = await page.evaluate(() => {
        const next = document.getElementById("next");
        for (let n = 0; n < 100 && !next.disabled; n++) next.click();
        document.querySelector("#save + button").click();
        window.dispatchEvent(new Event("pagehide"));
        return window.saved;
      });
      assert.equal(result["cmi.completion_status"], "completed");
      assert.deepEqual(errors, []);
      passed++;
    }
  }
  console.log(courses.length, "series,", passed, "independent SCOs completed");
} finally {
  await browser.close();
}
