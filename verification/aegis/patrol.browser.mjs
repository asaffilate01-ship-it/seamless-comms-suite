// Use only the synthetic build command in the acceptance guide. No real network or sensor calls.
import { readFile as readDownload } from "node:fs/promises";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepare } from "./patrol-fixture.mjs";
const { db, admin, user, t, as, enrol, act, submit, call } = await prepare();
const reviewer = crypto.randomUUID();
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
let truncate = false;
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
    if (name === "vx_control_snapshot")
      return respond(await call(actor, "select vx_control_snapshot($1) v", t));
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
    if (
      ["vx_prepare_sheet", "vx_review_sheet", "vx_price", "vx_batch", "vx_field_page"].includes(
        name,
      )
    ) {
      const v = request.postDataJSON();
      if (name === "vx_field_page")
        return respond(
          await as(actor, "select * from vx_field_page($1,$2,$3)", t, v.stamp, v.cursor_id),
        );
      const params = {
        vx_prepare_sheet: [t, v.op, v.expected, v.unpaid],
        vx_price: [t, v.op, v.expected, v.labour, v.client],
        vx_review_sheet: [t, v.sheet, v.outcome, v.note],
        vx_batch: [t, v.req, v.kind, v.ids],
      }[name];
      return respond(
        await call(
          actor,
          "select " + name + "(" + params.map((_, i) => "$" + (i + 1)).join(",") + ") v",
          ...params,
        ),
      );
    }
    if (name === "vx_export_batches" && url.searchParams.has("id"))
      return respond(
        (
          await as(
            actor,
            "select * from vx_export_batches where id=$1",
            url.searchParams.get("id").slice(3),
          )
        )[0],
      );
    if (name === "tenant_members")
      return respond([
        {
          tenant_id: t,
          role: actor === admin ? "owner" : actor === reviewer ? "admin" : "agent",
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
        "vx_current_rates",
        "vx_timesheets",
        "vx_export_batches",
        "vx_attendance",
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
    const rows = await as(actor, "select " + cols + " from " + name + " where tenant_id=$1", t);
    if (request.headers().prefer?.includes("count=exact")) {
      headers["Content-Range"] = (rows.length ? "0-" + (rows.length - 1) : "*") + "/" + rows.length;
      if (truncate && name === "vx_timesheets") return respond([]);
    }
    return respond(rows);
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
  assert.equal(await btn("Analysis").count(), 0);
  await db.query("insert into auth.users(id) values($1)", [reviewer]);
  await db.query("insert into tenant_members values($1,$2,'admin')", [t, reviewer]);
  const op = await call(user, "select operation_id v from vx_attendance");
  await db.exec(
    "update aegis_field_events set recorded_at=now()-interval '1 hour' where kind='attendance_in'",
  );
  await as(
    user,
    "insert into aegis_field_events(tenant_id,operation_id,kind,request_id) select $1,$2,'welfare_check',gen_random_uuid() from generate_series(1,1001)",
    t,
    op,
  );
  await as(
    user,
    "insert into aegis_field_events(tenant_id,operation_id,kind,request_id) values($1,$2,'attendance_out',gen_random_uuid())",
    t,
    op,
  );
  await as(admin, "update aegis_operations set status='completed',revision=4 where id=$1", op);
  actor = admin;
  await login();
  await btn("Records").click();
  await btn("Check connections").click();
  await visible("All six counters returned");
  await visible("Financial registers responded");
  await visible("Disabled in this build");
  await btn("Older events").click();
  await visible("Field log · page 2");
  await btn("Newer events").click();
  await visible("Field log · page 1");
  await btn("Analysis").click();
  await page.getByLabel("Labour £/hour").fill("15.25");
  await page.getByLabel("Client £/hour").fill("24");
  await btn("Save rates").click();
  await visible("Estimated balance");
  await btn("Review & export").click();
  await page.getByLabel("Unpaid minutes").fill("10");
  await btn("Submit for review").click();
  await visible("Waiting for another authorised reviewer.");
  await layout();
  actor = reviewer;
  await login();
  await btn("Analysis").click();
  await page.getByLabel("Review outcome").selectOption("approved");
  await page.getByLabel("Decision reason").fill("Checked synthetic shift");
  await btn("Record timesheet decision").click();
  await visible("Checked synthetic shift");
  truncate = true;
  await btn("Costs & rates").click();
  await btn("Review & export").click();
  await visible("Could not verify the full review register");
  assert.equal(await btn("Prepare payroll batch").count(), 0);
  truncate = false;
  await btn("Retry register").click();
  await visible("Checked synthetic shift");
  console.log("PASS partial financial list blocks preparation until successful reload");
  page.once("dialog", async (d) => d.accept());
  await btn("Prepare payroll batch").click();
  await visible("Batch history · all sites and dates (1)");
  await page.locator("summary").filter({ hasText: "Batch history" }).click();
  await layout();
  const downloading = page.waitForEvent("download");
  await btn("Download payroll CSV").click();
  const csv = await readDownload(await (await downloading).path(), "utf8");
  assert(csv.includes(user) && csv.includes("labour_gbp") && !csv.includes("client_gbp"));
  console.log(
    "PASS field paging at 1,000+ events and supervisor rate, submit, independent approval, batch and CSV journey",
  );
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(0, 1400));
  throw e;
} finally {
  await browser.close();
  await db.close();
}
