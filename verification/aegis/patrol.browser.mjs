// Use only the synthetic build command in the acceptance guide. No real network or sensor calls.
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepare } from "./patrol-fixture.mjs";
const { db, admin, user, t, as, enrol, act, submit, call } = await prepare();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  headless: true,
});
const ctx = await browser.newContext({
  permissions: ["geolocation"],
  geolocation: { latitude: 51, longitude: -1, accuracy: 6 },
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.setDefaultTimeout(18000);
let actor = user,
  device,
  lost = true,
  attempts = [],
  refuse = false;
const app = "http://localhost:4197";
const btn = (name) => page.getByRole("button", { name, exact: true });
const visible = async (text) =>
  page.getByText(text, { exact: false }).first().waitFor({ state: "visible" });
await ctx.route("**/*", async (route) => {
  const request = route.request(),
    url = new URL(request.url());
  const headers = {
    "Access-Control-Allow-Origin": app,
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Expose-Headers": "*",
  };
  const respond = (value, status = 200) =>
    route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(value),
    });
  try {
    if (url.origin === app) {
      const path = url.pathname;
      if (path !== "/" && !/^\/assets\/[a-zA-Z0-9_.-]+$/.test(path)) return route.abort();
      const src = await readFile(
        new URL(
          "../../apps/vardelyx/dist" + (path === "/" ? "/index.html" : path),
          import.meta.url,
        ),
      );
      return route.fulfill({
        body: src,
        contentType: path.endsWith(".css")
          ? "text/css"
          : path.endsWith(".js")
            ? "text/javascript"
            : "text/html",
      });
    }
    if (url.origin !== "https://fixture.invalid") throw Error("Build must use fixture.invalid");
    if (request.method() === "OPTIONS") return respond({});
    if (url.pathname === "/auth/v1/token")
      return respond({
        access_token: "synthetic",
        refresh_token: "synthetic",
        token_type: "bearer",
        expires_in: 3600,
        user: { id: actor, email: "pilot@example.invalid" },
      });
    const name = url.pathname.split("/").at(-1);
    if (name === "vx_enrol") {
      const record = await enrol();
      device = record.device;
      return respond(record);
    }
    if (name === "vx_submit") {
      if (refuse) return respond({ code: "42501", message: "Synthetic refusal" }, 403);
      const packet = request.postDataJSON();
      attempts.push(packet);
      const receipt = await submit(packet);
      if (lost) {
        lost = false;
        return respond({ message: "Simulated lost response" }, 503);
      }
      return respond(receipt);
    }
    if (name === "vx_decide") {
      const { t, u, req, outcome, note } = request.postDataJSON();
      await call(actor, "select vx_decide($1,$2,$3,$4,$5)", t, u, req, outcome, note);
      return respond(null);
    }
    if (name === "tenant_members")
      return respond([
        {
          tenant_id: t,
          role: actor === admin ? "owner" : "agent",
          user_id: actor,
          tenants: { name: "Synthetic firm" },
        },
      ]);
    if (name === "tenant_products") return respond([{ tenant_id: t }]);
    if (
      ![
        "aegis_operations",
        "aegis_field_events",
        "aegis_checkpoints",
        "vx_devices",
        "aegis_handovers",
        "vx_cost_rates",
        "vx_patrol_receipts",
        "vx_points",
        "vx_jobs",
        "vx_rota",
        "vx_fixes",
      ].includes(name)
    )
      throw Error("Unexpected request " + name);
    if (name === "vx_patrol_receipts" && url.searchParams.has("decision"))
      return respond(
        await as(
          actor,
          "select * from vx_patrol_receipts where tenant_id=$1 and result='review' and decision is null",
          t,
        ),
      );
    const cols = name === "vx_points" ? "checkpoint_id,method,radius,one_use" : "*";
    return respond(await as(actor, "select " + cols + " from " + name + " where tenant_id=$1", t));
  } catch (e) {
    errors.push(e.message);
    return respond({ message: "Fixture error" }, 500);
  }
});
async function login() {
  await page.goto(app);
  await page.getByLabel("Work email").fill("pilot@example.invalid");
  await page.getByLabel("Password").fill("for-tests-only");
  await btn("Continue").click();
  await btn("My shift").waitFor();
}
async function layout() {
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 870 });
    for (const scale of [100, 200]) {
      assert.ok(
        await page.evaluate((scale) => {
          document.documentElement.style.fontSize = scale + "%";
          return document.documentElement.scrollWidth <= innerWidth + 1;
        }, scale),
        "Horizontal overflow at " + width + " / " + scale,
      );
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  }
}
async function inspect(action) {
  const name =
    "vx-patrol-" +
    createHash("sha256")
      .update(JSON.stringify(["https://fixture.invalid", t, user]))
      .digest("hex");
  return page.evaluate(
    async ({ action, name }) => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open(name);
        r.onsuccess = () => resolve(r.result);
      });
      const tx = db.transaction(["keys", "queue"], "readwrite");
      const read = (req) => new Promise((resolve) => (req.onsuccess = () => resolve(req.result)));
      const [keys, rows] = await Promise.all([
        read(tx.objectStore("keys").get("current")),
        read(tx.objectStore("queue").getAll()),
      ]);
      if (action === "tamper") {
        const row = rows[0];
        new Uint8Array(row.box)[0] ^= 1;
        tx.objectStore("queue").put(row);
      }
      await new Promise((resolve) => (tx.oncomplete = resolve));
      db.close();
      return {
        count: rows.length,
        safe:
          !keys.aes.extractable &&
          !keys.proof.extractable &&
          rows.every((r) => r.box instanceof ArrayBuffer && !r.payload && !r.tag && !r.x),
      };
    },
    { action, name },
  );
}
try {
  await login();
  await btn("My shift").click();
  await btn("Register this browser").click();
  await visible("Device submitted");
  assert.ok(await btn("GPS · Front gate").isDisabled());
  await act(device);
  await login();
  await btn("My shift").click();
  await visible("Approved device");
  await ctx.setOffline(true);
  await visible("Last known shift");
  await ctx.setGeolocation({ latitude: 51, longitude: -1, accuracy: 6 });
  await btn("GPS · Front gate").focus();
  await page.keyboard.press("Enter");
  await visible("1 pending");
  assert.deepEqual(await inspect(), { count: 1, safe: true });
  assert.equal(attempts.length, 0);
  await layout();
  console.log(
    "PASS offline keyboard capture, non-exportable keys, encrypted row and 4 viewport widths at 100/200%",
  );
  await ctx.setOffline(false);
  await visible("Awaiting server receipt");
  assert.equal(attempts.length, 1);
  assert.equal((await inspect()).count, 1);
  await login();
  await btn("My shift").click();
  await visible("Last sync");
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal((await inspect()).count, 0);
  assert.equal((await as(admin, "select * from vx_patrol_receipts")).length, 1);
  console.log(
    "PASS dropped acknowledgement, page restart, authenticated replay with identical bytes, single database receipt",
  );
  actor = admin;
  await login();
  await btn("Patrol log").click();
  await visible("Needs review · 1");
  await visible("0 pending · 0 held");
  assert.equal(await page.getByText("Approved device", { exact: true }).count(), 0);
  await layout();
  await page.getByLabel("Independent review").selectOption("confirmed");
  await page.getByLabel("Reason").fill("Compared with test log");
  await btn("Record decision").click();
  await visible("Needs review · 0");
  assert.equal(await call(admin, "select decision v from vx_patrol_receipts"), "confirmed");
  console.log("PASS independent supervisor review and mobile layout");
  for (const name of [
    "Live ops",
    "Roster",
    "Facilities",
    "Handover",
    "Analysis",
    "Sites & tags",
    "Records",
  ]) {
    if (!(await btn(name).isVisible())) await btn("More").click();
    await btn(name).click();
    await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
    await layout();
    if (process.env.VX_PREVIEW && name === "Live ops") {
      await page.setViewportSize({ width: 390, height: 840 });
      await page.screenshot({ path: process.env.VX_PREVIEW });
    }
  }
  console.log("PASS all supervisor sections at 360, 390, 768 and 1440px");
  actor = user;
  await login();
  await btn("My shift").click();
  await visible("Approved device");
  // Force a transaction abort. No positive acknowledgement or automatic online fallback.
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const req = add.apply(this, args);
      if (this.name === "queue") {
        this.transaction.abort();
        IDBObjectStore.prototype.add = add;
      }
      return req;
    };
  });
  await ctx.setGeolocation({ latitude: 51, longitude: -1, accuracy: 6 });
  await btn("GPS · Front gate").click();
  await visible("Scan not saved");
  assert.equal((await inspect()).count, 0);
  assert.equal(attempts.length, 2);
  console.log("PASS aborted local write, no false confirmation or fallback upload");
  refuse = true;
  await ctx.setGeolocation({ latitude: 51, longitude: -1, accuracy: 6 });
  await btn("GPS · Front gate").click();
  await visible("Server refused");
  assert.equal((await inspect()).count, 1);
  await inspect("tamper");
  refuse = false;
  await btn("Retry sync").click();
  await visible("Unreadable");
  assert.equal(attempts.length, 2);
  assert.equal((await inspect()).count, 1);
  console.log("PASS refusal and corrupt ciphertext held with no upload or silent discard");
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(0, 1400));
  throw e;
} finally {
  await browser.close();
  await db.close();
}
