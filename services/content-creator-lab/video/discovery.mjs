import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { canonical } from "../web/evidence.js";
export function collection(raw) {
  const u = new URL(raw);
  if (
    !["youtube.com", "www.youtube.com", "m.youtube.com"].includes(u.host) ||
    u.username ||
    u.password ||
    u.protocol !== "https:"
  )
    throw Error();
  const base = "https://www.youtube.com";
  const list = u.searchParams.get("list");
  if (
    ["/playlist", "/watch"].includes(u.pathname) &&
    /^[A-Za-z0-9_-]{10,100}$/.test(list || "")
  )
    return base + "/playlist?list=" + list;
  const path = u.pathname.replace(/(\/videos)?\/?$/, "");
  if (/^\/(?:@[a-zA-Z0-9_.-]{3,30}|channel\/UC[\w-]{22})$/.test(path))
    return base + path + "/videos";
  throw Error();
}
export function discoverRoute(env, exec = promisify(execFile)) {
  let busy = false;
  return async (body, send) => {
    if (env.OQ_CAPTIONS_ENABLED !== "1") return send({}, 503);
    if (busy) return send({}, 429);
    const { page, authorised } = body;
    if (!Number.isInteger(page) || page < 1 || page > 50 || authorised !== true)
      return send({}, 400);
    busy = true;
    try {
      const url = collection(body.url);
      const { stdout } = await exec(
        "yt-dlp",
        [
          "--ignore-config",
          "--no-plugin-dirs",
          "--no-cache-dir",
          "--flat-playlist",
          "--skip-download",
          "--socket-timeout",
          "10",
          "--retries",
          "1",
          "--playlist-items",
          String((page - 1) * 50 + 1) + ":" + page * 50,
          "--print",
          "%(id)s",
          url,
        ],
        {
          timeout: 45000,
          maxBuffer: 16384,
          env: { PATH: process.env.PATH, LANG: "C.UTF-8" },
        },
      );
      const links = [
        ...new Set(
          stdout
            .split(/\r?\n/)
            .filter((id) => /^[\w-]{11}$/.test(id))
            .slice(0, 50)
            .map((id) => canonical("https://youtu.be/" + id)),
        ),
      ];
      return send({ links });
    } catch {
      return send({}, 422);
    } finally {
      busy = false;
    }
  };
}
