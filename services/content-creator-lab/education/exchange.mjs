import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { learner } from "../web/course.js";
import { requireValue as check } from "../portability/records.mjs";
import { bankFor } from "../portability/practice.mjs";
const hash = (x) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const uuid = (x) =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x);
export function exchange(db, config, assigned, now = Date.now) {
  const { org, tenant, connection: cfg } = config;
  const active = () =>
    cfg?.enabled === true &&
    Date.parse(cfg.expires) > now() &&
    /^[a-f0-9]{64}$/.test(cfg.key) &&
    new Set(cfg.key).size > 1;
  const one = (q, ...a) => db.prepare(q).get(...a),
    run = (q, ...a) => db.prepare(q).run(...a);
  db.exec(`CREATE TABLE IF NOT EXISTS edu_release(id TEXT PRIMARY KEY,course TEXT,revision INTEGER,body TEXT,digest TEXT,actor TEXT,created INTEGER,ack INTEGER,decision TEXT,UNIQUE(course,revision));
 CREATE TABLE IF NOT EXISTS edu_signal(id TEXT PRIMARY KEY,release TEXT,kind TEXT,received INTEGER,body TEXT);
 CREATE INDEX IF NOT EXISTS edu_signal_by_release ON edu_signal(release,received);`);
  function binding(id) {
    const c = config.runs[id]?.exchange;
    check(
      active() &&
        assigned.has(id) &&
        uuid(c?.course) &&
        Number.isSafeInteger(c.revision) &&
        c.revision > 0,
    );
    return c;
  }
  function release(actor, id) {
    const c = binding(id),
      r = assigned.get(id);
    check(
      actor.org === org &&
        actor.tenant === tenant &&
        actor.mfa &&
        actor.role === "director" &&
        r.staff.director === actor.id,
    );
    check(
      [
        "reviewed",
        "enrolled",
        "planned",
        "studying",
        "assessing",
        "decision",
        "closed",
      ].includes(r.op.view(actor, id)?.phase),
    );
    const course = learner(
        r.op.edition ? r.op.edition(actor, id, r.course) : r.course,
      ),
      media = c.media || [];
    check(media.length <= 100);
    const assets = media.map(({ module, url, digest, caption, rights }) => {
      const u = new URL(url);
      check(
        Number.isInteger(module) &&
          course.classes[module - 1] &&
          u.protocol === "https:" &&
          cfg.assetOrigins?.includes(u.origin) &&
          !u.username &&
          !u.password &&
          !u.search &&
          !u.hash &&
          /^[a-f0-9]{64}$/.test(digest) &&
          typeof caption === "string" &&
          caption.trim() &&
          typeof rights === "string" &&
          rights.trim(),
      );
      return { module, url, digest, caption };
    });
    const questions = bankFor(org, config.runs[id].plan,config.faDraft).map(
      ({ outcome, prompt, options }) => ({ outcome, prompt, options }),
    );
    const content = {
      title: course.title,
      version: course.version,
      outcomes: course.outcomes,
      modules: course.classes.map((l, i) => ({
        number: i + 1,
        lesson: l,
        assets: assets.filter((x) => x.module === i + 1),
      })),
      questions,
    };
    const digest = hash(content);
    check(Buffer.byteLength(JSON.stringify(content)) < 5000000);
    const old = one(
      "SELECT id,digest,revision FROM edu_release WHERE course=? ORDER BY revision DESC LIMIT 1",
      c.course,
    );
    if (old?.revision === c.revision) {
      check(old.digest === digest);
      return old.id;
    }
    check(!old || old.revision < c.revision);
    const event = randomUUID();
    run(
      "INSERT INTO edu_release VALUES(?,?,?,?,?,?,?,NULL,NULL)",
      event,
      c.course,
      c.revision,
      JSON.stringify(content),
      digest,
      actor.id,
      now(),
    );
    return event;
  }
  function status(id, actor) {
    const r = assigned.get(id);
    check(
      r &&
        actor.org === org &&
        actor.tenant === tenant &&
        actor.mfa &&
        ["director", "reviewer", "moderator"].includes(actor.role) &&
        actor.id === r.staff[actor.role],
    );
    const c = binding(id);
    const row = one(
      "SELECT id,revision,created,ack,decision FROM edu_release WHERE course=? AND revision=?",
      c.course,
      c.revision,
    );
    if (!row) return { state: "Awaiting release" };
    const summary = db
      .prepare(
        "SELECT kind,count(*) n FROM edu_signal WHERE release=? GROUP BY kind",
      )
      .all(row.id);
    return {
      state: row.decision || (row.ack ? "Staged" : "Awaiting receipt"),
      ...row,
      summary,
    };
  }
  function transport(headers, input, pendingAllowed) {
    try {
      const auth = String(headers.get("authorization") || "");
      check(
        active() &&
          auth.length === 71 &&
          /^Bearer [a-f0-9]{64}$/.test(auth) &&
          timingSafeEqual(Buffer.from(auth.slice(7)), Buffer.from(cfg.key)),
      );
      const { org: o, tenant: t, action, data: d } = JSON.parse(input);
      check(org === o && tenant === t);
      let data;
      if (action === "pending") {
        const x = one(
          "SELECT * FROM edu_release WHERE ack IS NULL ORDER BY rowid LIMIT 1",
        );
        if(x && pendingAllowed){
          const denied=()=>Response.json({error:"Exchange declined"},{status:403});
          return pendingAllowed(x).then(ok=>{
            if(!ok||!active()||!one("SELECT id FROM edu_release WHERE id=? AND ack IS NULL",x.id))return denied();
            const {id,course,revision,body,digest}=x;
            return Response.json({org,tenant,data:{id,course,revision,content:JSON.parse(body),digest}});
          }).catch(denied);
        }
        data = x
          ? {
              id: x.id,
              course: x.course,
              revision: x.revision,
              content: JSON.parse(x.body),
              digest: x.digest,
            }
          : null;
      } else if (action === "ack") {
        check(
          uuid(d.id) &&
            run(
              "UPDATE edu_release SET ack=coalesce(ack,?) WHERE id=? AND digest=?",
              now(),
              d.id,
              d.digest,
            ).changes === 1,
        );
        data = { id: d.id };
      } else if (action === "event") {
        const x = one(
          "SELECT * FROM edu_release WHERE id=? AND ack IS NOT NULL",
          d.release,
        );
        check(x && uuid(d.id));
        const { id, release, type, value, module, subject } = d;
        const review = type === "review";
        if (review)
          check(
            ["approved", "returned"].includes(value) &&
              (!x.decision || x.decision === value),
          );
        else {
          check(
            uuid(subject) &&
              x.decision === "approved" &&
              Number.isInteger(module) &&
              module > 0 &&
              module <= JSON.parse(x.body).modules.length,
          );
          const allowed = Object.values(config.runs).some(
            (r) =>
              r.exchange?.course === x.course &&
              r.exchange.revision === x.revision &&
              r.exchange.subject === subject &&
              r.exchange.allowReturn === true,
          );
          check(allowed);
          const valid = {
            progress: 100,
            grade: 100,
            minutes: 1440,
            attendance: ["present", "absent", "excused"],
            iqa: ["sampled", "confirmed", "returned"],
            completion: ["completed", "withdrawn"],
          };
          check(
            Object.hasOwn(valid, type) &&
              (Array.isArray(valid[type])
                ? valid[type].includes(value)
                : Number.isFinite(value) && value >= 0 && value <= valid[type]),
          );
        }
        const body = JSON.stringify(
          review
            ? { id, release, type, value }
            : { id, release, type, value, module, subject },
        );
        const prior = one("SELECT body FROM edu_signal WHERE id=?", id);
        if (prior) check(prior.body === body);
        else {
          db.exec("BEGIN IMMEDIATE");
          try {
            if (review)
              run(
                "UPDATE edu_release SET decision=? WHERE id=?",
                value,
                release,
              );
            run(
              "INSERT INTO edu_signal VALUES(?,?,?,?,?)",
              id,
              release,
              type,
              now(),
              body,
            );
            db.exec("COMMIT");
          } catch (e) {
            db.exec("ROLLBACK");
            throw e;
          }
        }
        data = { id };
      } else if (action === "certificate") {
        check(uuid(d.reference));
        const item = cfg.certificates?.[d.reference];
        data = {
          valid: !!(
            item?.verified === true &&
            item.org === org &&
            item.tenant === tenant &&
            item.revoked === false &&
            Date.parse(item.expires) > now() &&
            item.evidence
          ),
        };
      } else throw Error();
      return Response.json({ org, tenant, data });
    } catch {
      return Response.json({ error: "Exchange declined" }, { status: 403 });
    }
  }
  return { release, status, transport };
}

