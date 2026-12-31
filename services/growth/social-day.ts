// Node 24. Process one London day of local Voxentri proofs. No platform or model calls.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { captions } from "../../src/modules/creative/social-copy.ts";

export async function daily(
  dir: string,
  day: string,
  submit?: (data: object) => Promise<void>,
) {
  const read = (name: string) => readFile(join(dir, name));
  const json = async (name: string) =>
    JSON.parse((await read(name)).toString("utf8"));
  const brief = await json("brief.json"),
    proof = await json("proof.json");
  const hash = async (name: string) =>
    createHash("sha256")
      .update(await read(name))
      .digest("hex");
  if (
    brief.format !== "voxentri.connect-brief.v1" ||
    brief.source !== "omniqora.ads" ||
    proof.format !== "voxentri.social-proof.v1" ||
    proof.status !== "review" ||
    brief.requestId !== proof.brief ||
    proof.video !== (await hash("proof.mp4")) ||
    proof.cover !== (await hash("cover.png")) ||
    !brief.objective.startsWith(brief.title + "\n")
  )
    throw Error("Review the local proof bundle");
  const items = captions(
    {
      objective: brief.title,
      message: brief.objective.slice(brief.title.length + 1),
      call_to_action: brief.cta,
    },
    day,
  );
  if (items.some((i) => i.caption.length > (i.channel === "X" ? 280 : 2200)))
    throw Error("Review caption lengths");
  const payload = {
    brief: proof.brief,
    kind: "post",
    cover: proof.cover,
    video: proof.video,
    items,
  };
  const output = JSON.stringify(
    { day, status: "pending local review", ...payload },
    null,
    2,
  );
  try {
    await writeFile(join(dir, "captions.json"), output, { flag: "wx" });
  } catch {
    if ((await read("captions.json")).toString() !== output)
      throw Error("Existing captions differ. Review them manually.");
  }
  if (submit) await submit(payload);
  return items;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [root, mode] = process.argv.slice(2);
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
  }).format(new Date());
  const send = async (payload: object) => {
    const {
      SOCIAL_TENANT: tenant,
      SOCIAL_USER_JWT: token,
      SUPABASE_URL: url,
      SUPABASE_ANON_KEY: key,
    } = process.env;
    if (
      !tenant ||
      !token ||
      !key ||
      !url ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)
    )
      throw Error("Configure a tenant and short-lived author session");
    const res = await fetch(new URL("/rest/v1/rpc/social_desk", url), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        _tenant: tenant,
        _day: day,
        _action: "submit",
        _payload: payload,
      }),
    });
    if (!res.ok)
      throw Error(
        "Review submission failed. Check session, duplicate slots, kit and disclosures.",
      );
  };
  await daily(
    join(root, day),
    day,
    mode === "--request-review" ? send : undefined,
  );
  console.log(
    mode === "--request-review"
      ? "Moderation requested"
      : "Local captions prepared",
  );
}
