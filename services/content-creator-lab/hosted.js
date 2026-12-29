import {activityPack,buildSet} from './portability/standards.mjs'
import {airPlans,airCourse} from './curriculum/aviation.mjs';
import { workstation } from "./video/cut.mjs";
import {edition,textbook} from "./video/editions.mjs";
import {discoverRoute} from "./video/discovery.mjs";
import { captionRoute } from "./video/captions.mjs";
import { library as videoLibrary } from "./video/library.mjs";
import { teacherFile } from "./delivery/teacher.mjs";
import { simulator } from "./delivery/simulator.mjs";
import { sequencePackage } from "./portability/pack.mjs";
import { rehearsal, bankFor } from "./portability/practice.mjs";
import { packCourse, questionArchive } from "./portability/pack.mjs";
import { annual } from "./curriculum/year.mjs";
import { gateway } from "./education/gateway.mjs";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { handout } from "./curriculum/player.mjs";
import { plans, pack } from "./curriculum/pilots.mjs";
import { catalog } from "./catalog.js";
import { deck, handbook, assessment, player } from "./exports.js";
import { schools, learner, validate } from "./web/course.js";

const assets = {
  "/academic.js":"web/academic.js",
  "/classroom.html":"web/classroom.html",
  "/cut.js": "web/cut.js",
  "/factory.js": "web/factory.js",
  "/video-studio.js": "web/video-studio.js",
  "/evidence.js": "web/evidence.js",
  "/ai-workshop.js": "web/ai-workshop.js",
  "/operations.js": "web/operations.js",
  "/inspect.js": "web/inspect.js",
  "/practice.js": "web/practice.js",
  "/session.js": "web/session.js",
  "/presenter.js": "web/presenter.js",
  "/equipment.js": "web/equipment.js",
  "/device.js": "web/device.js",
  "/assistant.js": "web/assistant.js",
  "/style.css": "web/style.css",
  "/production.js": "web/production.js",
  "/editions.js": "web/editions.js",
  "/campus.js": "web/campus.js",
  "/revisions.js": "web/revisions.js",
  "/course.js": "web/course.js",
  "/auth.js": "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
  "/": "web/campus.html",
};
export function hosted(env, remote = fetch) {
  const url = new URL(env.COMPASS_URL).origin,
    key = env.COMPASS_PUBLIC_KEY;
  if (!url.startsWith("https://") || !key?.startsWith("sb_publishable_"))
    throw Error("Missing Compass public settings");
  const cloud =
    env.RENDER_SERVICE_ID === "srv-dcm5fbpksfps73cqgvvg" &&
    !env.OQ_EDUCATION_SPACES;
  const captions = captionRoute(env);
  const discover = discoverRoute(env);
  const tracks = videoLibrary(env.OQ_VIDEO_DB);
  const practice = rehearsal();
  const simulate = simulator();
  const grants = JSON.parse(env.STUDIO_GRANTS || "{}");
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' " +
        url,
    );
    function send(value, status = 200, type = "application/json") {
      res.writeHead(status, { "Content-Type": type });
      res.end(type === "application/json" ? JSON.stringify(value) : value);
    }
    try {
      const path = new URL(req.url, "http://localhost").pathname;
      if (req.method === "GET") {
        if (path === "/health")
          return send({
            ok: true,
            mode: cloud
              ? "omniqora-proxy"
              : env.OQ_EDUCATION_SPACES
                ? "configured"
                : "file",
            courses: Object.keys(catalog).length,
          });
        if (path === "/config") return send({ url, key });
        if (Object.hasOwn(assets, path))
          return send(
            readFileSync(new URL(assets[path], import.meta.url)),
            200,
            (path === "/" || path === "/classroom.html")
              ? "text/html; charset=utf-8"
              : path.endsWith("css")
                ? "text/css"
                : "text/javascript",
          );
        return send({}, 404);
      }
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json"
      )
        return send({}, 405);
      if (path === "/api/education/v1" && !cloud) {
        if (!env.OQ_EDUCATION_SPACES)
          return send({ error: "Cloud connection unavailable" }, 503);
        const parts = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 6000000) return send({}, 413);
          parts.push(chunk);
        }
        const result = await gateway(
          new Request("https://lab.internal/api/education/v1", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: req.headers.authorization || "",
            },
            body: Buffer.concat(parts),
          }),
          env,
          remote,
        );
        return send(await result.json(), result.status);
      }
      const authorization = req.headers.authorization;
      if (!authorization?.startsWith("Bearer ")) return send({}, 401);
      const headers = { authorization, apikey: key };
      const call = async (p) => {
        const resp = await remote(url + p, {
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        return resp.ok ? resp.json() : null;
      };
      const user = await call("/auth/v1/user");
      if (!user?.id || !Object.hasOwn(grants, user.id)) return send({}, 403);
      // Only inspect claims after Compass has authenticated the exact token.
      const claims = JSON.parse(
        Buffer.from(authorization.split(".")[1], "base64url").toString(),
      );
      if (
        claims.sub !== user.id ||
        claims.aal !== "aal2" ||
        !(claims.exp > Date.now() / 1000) ||
        !user.factors?.some(
          (x) => x.status === "verified" && x.factor_type === "totp",
        )
      )
        return send({}, 403);
      const roles = await call(
        "/rest/v1/user_roles?select=role&user_id=eq." +
          encodeURIComponent(user.id) +
          "&role=eq.admin",
      );
      if (!Array.isArray(roles) || !roles.some((x) => x.role === "admin"))
        return send({}, 403);
      const orgs = grants[user.id].filter((k) => Object.hasOwn(catalog, k));
      if (path === "/access") return send(orgs);
      let bytes = 0;
      const parts = [];
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 12000000) return send({}, 413);
        parts.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(parts));
      const { org, i, course, format } = body;
      if (!orgs.includes(org)) return send({}, 403);
      if (path === "/cut-workstation") return send(await workstation(), 200, "application/octet-stream");
      if (path === "/video-discover") return await discover(body, send);
      if (path === "/video-captions") return await captions(body, send);
      if (path === "/video-library") {
        if (!env.OQ_VIDEO_DB) return send({}, 503);
        return send(tracks(org, user.id, body));
      }
      if (path === "/operations") return send(simulate(org, user.id, body));
      if (path === "/question-bank")
        return send(
          await questionArchive(bankFor(org,body.plan ?? "")),
          200,
          "application/octet-stream",
        );
      if (path === "/practice") return send(practice(org, user.id, body));
      if (cloud && (path === "/api/education/v1" || path === "/availability")) {
        const probe = path === "/availability";
        if (!probe && body.institution !== org) return send({}, 403);
        const result = await remote(
          "https://omniqora.itechlounge.co.uk/api/education/v1",
          {
            method: "POST",
            headers: { authorization, "content-type": "application/json" },
            body: JSON.stringify({
              institution: org,
              action: probe ? "list" : body.action,
              data: probe ? {} : body.data,
            }),
            redirect: "error",
            signal: AbortSignal.timeout(35000),
          },
        );
        if (probe)
          return send({
            configured: result.ok && Array.isArray(await result.json()),
          });
        if (!result.ok) return send({}, result.status);
        return send(await result.json());
      }
      if (path === "/availability") {
        const config = JSON.parse(env.OQ_EDUCATION_SPACES || "{}")[org];
        return send({
          configured: !!(
            config?.enabled &&
            config.staff?.includes(user.id) &&
            env.SUPABASE_SERVICE_ROLE_KEY &&
            Date.parse(config.expires) > Date.now()
          ),
        });
      }
      if (path === "/pilots")
        return send(
          [
            ...plans, ...airPlans,
            [
              "year",
              "Applied digital skills · 48 weeks",
              "skillfinch unipathway",
            ],
          ]
            .filter((p) => p[2].split(" ").includes(org))
            .map(([id, title]) => ({ id, title })),
        );
      if (path === "/pilot")
        return send(airPlans.some(([id])=>id===body.id) ? airCourse(org,body.id) : body.id === "year" ? annual(org) : pack(body.id, org));
      if (path === "/template") return send(catalog[org]);
      if (path !== "/file") return send({}, 404);
      const c = validate(course, true);
      if (c.school !== schools[org] || c.code !== catalog[org].code)
        return send({}, 403);
      let out;
      if (
        (format === "pptx" || format === "class") &&
        Number.isInteger(i) &&
        c.classes[i]
      )
        out = await deck(org, c, i, format === "pptx", "draft");
      else if (format === "guide" || format === "workbook")
        out = await handbook(org, c, format === "guide", "draft");
      else if (format === "paper" || format === "key")
        out = await assessment(c, format === "key");
      else if (format === "epub") out = await textbook(c);
      else if (format === "learnerBundle" || format === "staffBundle") out = await edition(org,c,format==="staffBundle");
      else if (format === "ilmvero") out = teacherFile(c, org);
      else if (format==="interchange") out=(await buildSet(c)).bytes;
      else if (format==="cmi5"||format==="xapi") out=await activityPack(c,format);
      else if (format === "scorm2004Series") out = await sequencePackage(c);
      else if (format === "scorm12" || format === "scorm2004")
        out = await packCourse(c, format);
      else if (format === "html")
        out =
          !c.classes.some((x) => x.content.slides.some((s) => s.kind)) &&
          org !== "lessonahead" && org !== "ilmvero" &&
          c.title === catalog[org].title &&
          c.version === catalog[org].version
            ? player(learner(c), schools[org] + " · Draft")
            : handout(c);
      else return send({}, 422);
      return send(out, 200, "application/octet-stream");
    } catch {
      send({ error: "Check session and course fields." }, 400);
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  hosted(process.env).listen(Number(process.env.PORT || 3400), "0.0.0.0");
