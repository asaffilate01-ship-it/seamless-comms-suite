import { hosted } from "./hosted.js";
import { once } from "node:events";
import { firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import { pack } from "./curriculum/pilots.mjs";
import JSZip from "jszip";
const app = hosted({
  COMPASS_URL: "https://example.invalid",
  COMPASS_PUBLIC_KEY: "sb_publishable_local",
});
app.listen(0, "127.0.0.1");
await once(app, "listening");
const a = pack("accounts", "skillfinch"),
  c = pack("accounts", "unipathway"),
  b = structuredClone(a);
b.version = "next";
b.classes[0].content.explanation = "New explanation";
const file = (x) => ({
  name: "course.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(x)),
});
const z = new JSZip();
z.file("h5p.json", JSON.stringify({ mainLibrary: "H5P.MultiChoice" }));
z.file(
  "content/content.json",
  JSON.stringify({
    question: "Test question?",
    answers: [
      { text: "True", correct: true },
      { text: "False", correct: false },
    ],
  }),
);
try {
  for (const engine of [firefox, webkit]) {
    const browser = await engine.launch({
      executablePath: process.env[engine.name().toUpperCase() + "_PATH"],
    });
    try {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      p.setDefaultTimeout(6500);
      p.on("console", (m) => {
        if (m.type() === "error") console.log(m.text().slice(0, 160));
      });
      p.on("pageerror", (e) => console.log("error", e.message));
      p.on("dialog", (dialog) => dialog.accept());
      await p.route("**/auth.js", (r) =>
        r.fulfill({
          contentType: "text/javascript",
          body: 'const ok=async()=>({data:{totp:[{id:"test"}],session:{access_token:"synthetic"}}});window.supabase={createClient:()=>({auth:{mfa:{listFactors:ok,challengeAndVerify:ok},signInWithPassword:ok,getSession:ok}})}',
        }),
      );
      for (const [path, json] of Object.entries({
        access: ["unipathway", "skillfinch"],
        template: c,
        pilots: [],
        availability: { configured: false },
      }))
        await p.route("**/" + path, (r) => r.fulfill({ json }));
      await p.goto("http://127.0.0.1:" + app.address().port);
      await p.fill("[name=email]", "demo@example.invalid");
      await p.fill("[name=password]", "synthetic");
      await p.click("#credentials button");
      await p.fill("[name=otp]", "000000");
      await p.click("#challenge button.primary");
      await p.waitForSelector("#editionHub");
      await p.click("#editionHub summary");
      await p.getByLabel("Original master").setInputFiles(file(a));
      await p.getByLabel("Revised master").setInputFiles(file(b));
      await p.getByText("Preview changes", { exact: true }).click();
      await p.getByLabel("New local edition").fill("Local 2");
      await p.getByText("Create private draft", { exact: true }).click();
      await p.waitForFunction(() =>
        document.querySelector("#schedule").textContent.includes("Local 2"),
      );
      await p.getByText("Import and try an H5P question").click();
      await p
        .getByLabel("Permitted H5P package")
        .setInputFiles({
          name: "test.h5p",
          mimeType: "application/zip",
          buffer: await z.generateAsync({
            type: "nodebuffer",
            compression: "DEFLATE",
          }),
        });
      await p.waitForFunction(() => !document.body.inert);
      await p.getByText("True", { exact: true }).click();
      await p.getByText("Correct", { exact: true }).waitFor();
      await p.getByLabel("Permission reference", { exact: true }).fill("DEMO");
      await p.getByText("Replace lesson quiz and private key").click();
      await p.click("#sessionPanel > summary");
      await p.getByText("Timed questions for this recording").click();
      await p.fill("#cueTime", "15");
      await p.click("#cueAdd");
      await p.getByText(/Remove · 15s · Test question/).waitFor();
      await p.selectOption("#lesson", "1");
      await p.waitForFunction(
        () => !document.querySelector("#cueList").childElementCount,
      );
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      console.log(engine.name(), "passed");
    } finally {
      await browser.close();
    }
  }
} finally {
  app.close();
}
