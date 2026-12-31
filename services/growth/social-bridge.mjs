// A local adapter. Never accepts arbitrary provider URLs or stores tokens.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { replySuggestion } from "../../src/modules/creative/social-copy.ts";

export function classify(text) {
  if (typeof text !== "string" || !replySuggestion(text)) return "escalate";
  return /^(hello|hi|hey|good )/i.test(text.trim()) ? "hello" : "thanks";
}
const id = (value) => {
  if (typeof value !== "string" || !/^[-_a-zA-Z0-9]{3,96}$/.test(value))
    throw Error("Invalid identifier");
  return value;
};
export function connector(profile, token, version, request = fetch) {
  const { channel, remote } = profile;
  const yt = channel === "YouTube",
    fb = channel === "Facebook",
    ig = channel === "Instagram";
  if (
    !token ||
    (!yt && !ig && !fb) ||
    (!yt && !/^v[0-9]{2}\.0$/.test(version ?? ""))
  )
    throw Error("Manual channel or missing configuration");
  id(remote);
  const root = yt
    ? "https://www.googleapis.com/youtube/v3/"
    : "https://graph.facebook.com/" + version + "/";
  async function call(path, params = {}, body) {
    const url = new URL(root + path);
    url.search = new URLSearchParams(params).toString();
    const res = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      method: body ? "POST" : "GET",
      body,
      headers: {
        Authorization: "Bearer " + token,
        ...(yt && body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!res.ok) throw Error("Provider refused request");
    const result = await res.json();
    if (result.error) throw Error("Provider error");
    return result;
  }
  async function verify() {
    const account = yt
      ? (await call("channels", { mine: "true", part: "id" })).items?.[0]?.id
      : fb
        ? (await call("me", { fields: "id" })).id
        : (await call("me", { fields: "instagram_business_account" }))
            .instagram_business_account?.id;
    if (account !== remote) throw Error("Account mismatch");
  }
  async function scan() {
    await verify();
    const out = [];
    if (yt) {
      const threads = await call("commentThreads", {
        part: "snippet",
        allThreadsRelatedToChannelId: remote,
        maxResults: "100",
        order: "time",
        textFormat: "plainText",
      });
      for (const row of threads.items) {
        const comment = row.snippet.topLevelComment;
        if (
          row.snippet.channelId !== remote ||
          comment.snippet.authorChannelId?.value === remote
        )
          continue;
        out.push({
          ref: id(comment.id),
          topic: classify(comment.snippet.textDisplay),
        });
      }
    } else {
      const posts = await call(remote + (fb ? "/posts" : "/media"), {
        fields: "id",
        limit: "5",
      });
      for (const post of posts.data.slice(0, 5)) {
        const comments = await call(id(post.id) + "/comments", {
          fields: fb ? "id,message,from" : "id,text,from",
          limit: "20",
        });
        for (const comment of comments.data.slice(0, 20)) {
          if (comment.from?.id === remote) continue;
          out.push({
            ref: id(comment.id),
            topic: classify(fb ? comment.message : comment.text),
          });
        }
      }
    }
    return out;
  }
  // Verify account and current public thread before reserving. Do not retry uncertain external writes.
  async function deliver(row, dir, ops) {
    if (
      !row ||
      row.profile !== profile.id ||
      row.channel !== channel ||
      row.state !== "approved" ||
      row.stale
    )
      throw Error("No current approval");
    const data = {
      id: row.id,
      kind: row.kind,
      channel,
      remote,
      caption: row.caption,
    };
    let send;
    if (row.kind === "reply") {
      const event = (await scan()).find((e) => e.ref === row.thread_ref);
      if (!event || event.topic === "escalate")
        throw Error("Manual handoff required");
      Object.assign(data, event);
      send = () =>
        yt
          ? call(
              "comments",
              { part: "snippet" },
              JSON.stringify({
                snippet: { parentId: event.ref, textOriginal: row.caption },
              }),
            )
          : call(
              event.ref + (fb ? "/comments" : "/replies"),
              {},
              new URLSearchParams({ message: row.caption }),
            );
    } else {
      if (!fb || row.kind !== "post") throw Error("Manual publishing required");
      await verify();
      const png = await readFile(join(dir, "cover.png"));
      const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
      data.cover = hash(png);
      data.video = hash(await readFile(join(dir, "proof.mp4")));
      if (data.cover !== row.cover || data.video !== row.video)
        throw Error("Wrong artwork");
      const form = new FormData();
      form.set("source", new Blob([png], { type: "image/png" }), "cover.png");
      form.set("caption", row.caption);
      send = () => call(remote + "/photos", {}, form);
    }
    if ((await ops("reserve", data))?.reserved !== row.id)
      throw Error("Missing reservation");
    const receipt = id((await send()).id);
    if ((await ops("receipt", { id: row.id, receipt }))?.recorded !== row.id)
      throw Error("Reconcile receipt");
    return "receipt recorded";
  }
  return { scan, verify, deliver };
}
export function client(env, request = fetch) {
  const {
    SOCIAL_TENANT: tenant,
    SOCIAL_USER_JWT: session,
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: key,
  } = env;
  if (
    !tenant ||
    !session ||
    !key ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url ?? "")
  )
    throw Error("Missing operator session");
  const rpc = async (name, args) => {
    const res = await request(new URL("/rest/v1/rpc/" + name, url), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + session,
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ _tenant: tenant, ...args }),
    });
    if (!res.ok) throw Error("Workspace unavailable");
    return res.json();
  };
  return {
    ops: (action, input = {}) =>
      rpc("social_ops", { _action: action, _input: input }),
    desk: (day) =>
      rpc("social_desk", { _day: day, _action: "list", _payload: {} }),
  };
}
export async function run(env, [mode, rowId, dir], request = fetch) {
  const { ops, desk } = client(env, request);
  const state = await ops("list");
  const profile = state.profiles.find((p) => p.id === env.SOCIAL_PROFILE_ID);
  if (!profile || profile.remote !== env.SOCIAL_ACCOUNT_ID)
    throw Error("Check pinned account");
  const bridge = connector(
    profile,
    env.SOCIAL_PROVIDER_TOKEN,
    env.META_GRAPH_VERSION,
    request,
  );
  if (mode === "verify") {
    await bridge.verify();
    return "identity matched";
  }
  if (mode === "poll") {
    const events = await bridge.scan();
    await ops("ingest", { profile: profile.id, events });
    return events.length + " top-level comments checked";
  }
  if (mode !== "deliver" || !rowId || env.SOCIAL_EXPLICIT_REVIEW_ID !== rowId)
    throw Error("Delivery disabled");
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
  }).format(new Date());
  const row = (await desk(day)).items.find((x) => x.id === rowId);
  return bridge.deliver(row, dir, ops);
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    console.log(await run(process.env, process.argv.slice(2)));
  } catch {
    console.error(
      "Stopped. Check account, approval, credentials and receipt status. Reconcile any reservation before taking further action.",
    );
    process.exitCode = 1;
  }
}
