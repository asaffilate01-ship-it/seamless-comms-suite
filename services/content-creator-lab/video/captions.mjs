import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { canonical } from "../web/evidence.js";
export function captionRoute(env, exec = promisify(execFile)) {
  let busy = false;
  return async (body, send) => {
    if (env.OQ_CAPTIONS_ENABLED !== "1") return send({}, 503);
    if (busy) return send({}, 429);
    const url = canonical(body.url);
    if (
      body.authorised !== true ||
      !/^([a-z]{2,3})(-[A-Za-z]{2,8})?$/.test(body.lang)
    )
      return send({}, 400);
    busy = true;
    try {
      const { stdout } = await exec(
        "python3",
        [
          "-I",
          fileURLToPath(new URL("./intake.py", import.meta.url)),
          url,
          "--authorised",
          "--lang",
          body.lang,
        ],
        {
          timeout: 55000,
          maxBuffer: 4100000,
          env: { PATH: process.env.PATH, LANG: "C.UTF-8" },
        },
      );
      if (!stdout.startsWith("WEBVTT")) throw Error();
      return send({ url, vtt: stdout });
    } catch {
      return send({}, 422);
    } finally {
      busy = false;
    }
  };
}
