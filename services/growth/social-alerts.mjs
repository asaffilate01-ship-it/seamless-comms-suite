// One private state directory per reviewer and tenant. No provider SDK or customer content.
import { client } from "./social-bridge.mjs";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
export async function digest(desk, day, dir, deliver) {
  const summary = await desk(day);
  if (!summary.reviewer) throw Error("Reviewer required");
  const pending = [];
  for (const row of summary.alerts) {
    const view = row.day === day ? summary : await desk(row.day);
    for (const i of view.items)
      if (i.state === "pending" && !i.mine) pending.push(i.id);
  }
  if (!pending.length) return "clear";
  const key = createHash("sha256")
    .update(pending.sort().join(","))
    .digest("hex");
  const message =
    "Omniqora Creative Studio has " +
    pending.length +
    " moderation requests. Open the private review queue. This notice does not publish anything.";
  try {
    await writeFile(join(dir, key + ".notice"), message, {
      flag: "wx",
      mode: 0o600,
    });
  } catch (e) {
    if (e.code === "EEXIST") return "already recorded";
    throw e;
  }
  if (!deliver) return "local notice";
  await deliver(message);
  return "submitted to mail relay";
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const { desk } = client(process.env);
  const recipient = process.env.SOCIAL_REVIEWER_EMAIL;
  const mail = process.argv[3] === "--email";
  if (
    mail &&
    !/^[a-zA-Z0-9][a-zA-Z0-9._+-]*@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(
      recipient ?? "",
    )
  )
    throw Error("One reviewer required");
  const send = (message) => {
    const res = spawnSync("/usr/sbin/sendmail", ["-i", "-t"], {
      timeout: 15000,
      input:
        "To: " +
        recipient +
        "\nSubject: Omniqora moderation requested\n\n" +
        message +
        "\n",
    });
    if (res.status !== 0) throw Error("Reconcile local notice before retrying");
  };
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
  }).format(new Date());
  console.log(await digest(desk, day, process.argv[2], mail ? send : null));
}
