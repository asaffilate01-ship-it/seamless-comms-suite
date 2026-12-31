import {relay} from '../portability/central.mjs'
import {activityPack,buildSet} from '../portability/standards.mjs'
import {bankFor} from '../portability/practice.mjs'
import {recordEvent} from '../portability/event.mjs'
import {liveRooms} from './live.mjs';
import {runCourse} from "../video/run-course.mjs";
import {timetable} from "./timetable.mjs";
import {authenticateWorker,exchangeSlot} from "./skillfinch-sync.mjs";
import {onRoster} from "./staff-link.mjs";
import {refresh} from "./sync.mjs";
import { releaseIssues } from "./release.mjs";
import { runtime } from "./runtime.mjs";
import {engagement,recordSummary} from "./engagement.mjs";
import {centreReport} from "./casework.mjs";
import { reviewBatch, verifiedPay } from "./handoff.mjs";
import { resources, reviewed, commissioning } from "./commission.mjs";
import { sequencePackage, packCourse } from "../portability/pack.mjs";
import { exchange } from "../education/exchange.mjs";
import { lifecycle } from "./lifecycle.mjs";
import { exams } from "./intelligence.mjs";
// Opt-in service for a single institution. No simulated actors or network writes.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { operations } from "./operations.mjs";
import { pack } from "../curriculum/pilots.mjs";
import { specialCourse } from "../curriculum/programmes.mjs";
import { learner } from "../web/course.js";
import { institutions } from "../education/connector.mjs";
import { requireValue as check } from "../portability/records.mjs";
import { attempt } from "../portability/attempt.mjs";
import { learningStore } from "../portability/learning-store.mjs";
const hash = (x) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const uuid = (x) =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x);
const reply = (status, value) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
// Compare the exact saved edition with this run's original library course.
// Return only field names and positions, never field contents or staff identities.
function lessonChanges(base, current) {
  return current.classes.flatMap(({ids, focus, content}, index) => {
    const initial = base.classes[index];
    const fields = Object.keys(content).filter(key =>
      key !== "slides" && content[key] !== initial.content[key]);
    if ((focus ?? "") !== (initial.focus ?? "")) fields.push("focus");
    if (JSON.stringify(ids) !== JSON.stringify(initial.ids)) fields.push("outcomes");
    const slides = content.slides.flatMap((slide, i) => {
      const original = initial.content.slides[i];
      return ["title","body","support","notes","kind"].some(key =>
        key === "kind" ? (slide.kind ?? "text") !== (original.kind ?? "text")
                       : slide[key] !== original[key]) ? [i + 1] : [];
    });
    return fields.length || slides.length ? [{lesson:index+1, fields, slides}] : [];
  });
}

async function authenticate(config, token, send) {
  check(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token) && token.length < 12288);
  const r = await send(config.auth + "/auth/v1/user", {
    headers: { Authorization: token, apikey: config.publicKey },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  check(r.ok);
  const user = await r.json();
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
  check(
    uuid(user.id) &&
      user.id === claims.sub &&
      claims.aal === "aal2" &&
      Number.isFinite(claims.exp) &&
      claims.exp > Date.now() / 1000 &&
      user.factors?.some((f) => f.status === "verified"),
  );
  const grant = user.app_metadata?.academic_delivery?.[config.org];
  check(grant?.tenant === config.tenant && grant.active === true);
  return {
    id: user.id,
    role: grant.role,
    org: config.org,
    tenant: config.tenant,
    mfa: true,
  };
}
export function delivery(config, send = fetch, readSource) {
  if(config.sync||config.staffConfig||config.timetableKey)config={...config,requireRelease:true};
  const { org, tenant, runs, path } = config;
  check(
    institutions.includes(org) &&
      uuid(tenant) &&
      /^https:\/\/[a-z0-9.-]+$/.test(config.auth) &&
      config.publicKey &&
      path.startsWith("/") &&
      Object.keys(runs).length,
  );
  const db = new DatabaseSync(path);
  const assigned = new Map();
  try {
    db.exec(
      "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS binding(slot TEXT PRIMARY KEY,digest TEXT NOT NULL)",
    );
    const bind = (slot, value) => {
      const digest = hash(value);
      db.prepare("INSERT OR IGNORE INTO binding VALUES(?,?)").run(slot, digest);
      check(
        db.prepare("SELECT digest FROM binding WHERE slot=?").get(slot)
          .digest === digest,
      );
    };
    db.exec("BEGIN IMMEDIATE");
    bind("institution", [org, tenant, config.auth]);
    if(config.sync)bind("approval-sync",[config.studioTenant,config.origin,config.service,config.sync.studio,config.sync.receiver]);
    else check(!db.prepare("select 1 from binding where slot='approval-sync'").get());
    if(config.sync?.mode==="views")bind("restricted-views",true);
    else check(!db.prepare("select 1 from binding where slot='restricted-views'").get());
    if(config.staffConfig)bind("staff-ledger",config.staffConfig);
    else check(!db.prepare("select 1 from binding where slot='staff-ledger'").get());
    const rosterRoles=new Map();
    const mappedLectures=new Set();
    if(config.timetableKey)check(org==="unipathway"&&/^[a-f0-9]{64}$/.test(config.timetableKey));
    for (const [key, { staff, plan, registration, market }] of Object.entries(
      runs,
    )) {
      check(
        uuid(key) &&
          uuid(registration) &&
          Object.keys(staff).length === 10 &&
          Object.values(staff).every(uuid) &&
          ["UK", "PK", "DE"].includes(market),
      );
      for(const [role,subject] of Object.entries(staff)){
        check(!rosterRoles.has(subject)||rosterRoles.get(subject)===role);
        rosterRoles.set(subject,role);
      }
      const lecture=runs[key].scheduleLecture;
      if(lecture!==undefined){
        check(org==="unipathway" && uuid(lecture) && !mappedLectures.has(lecture) && market==="PK");
        mappedLectures.add(lecture);
        bind("weekly/"+key,lecture);
        bind("lecture/"+lecture,key);
      }else check(!db.prepare("select 1 from binding where slot=?").get("weekly/"+key));
      const course = plan==="video" ? runCourse(config,key) : specialCourse(org,plan,config.faDraft) ?? pack(plan, org);
      bind("run/" + key, [
        Object.entries(staff).sort(),
        registration,
        course,
        market,
      ]);
      bind("registration/" + registration, key);
      assigned.set(key, {
        staff: { ...staff },
        course,
        registration,
        market,
        op: operations(db, staff, Date.now, config.planning, runs[key].seats, org==="skillfinch"?runs[key].skillfinch:undefined,registration),
      });
    }
    db.exec("COMMIT");
  } catch (e) {
    db.close();
    throw e;
  }
  const live=liveRooms(db,config);
  let timer
  if(config.lrs){
    const drain=relay(db,{...config.lrs,org,tenant})
    const sync=()=>drain().catch(()=>console.error('Central LRS sync pending. Check scoped connection and receipts.'))
    timer=setInterval(sync,15000);timer.unref();sync()
  }
  const connect = exchange(db, config, assigned);
  const accounts = lifecycle(db, config);
  const poll=engagement(db,config);
  const exam = exams(db, config);
  async function pendingAllowed(row){
    const matches=Object.entries(runs).filter(([,r])=>r.exchange?.course===row.course&&r.exchange.revision===row.revision);
    if(matches.length!==1)return false;
    const [id,r]=matches[0], item=assigned.get(id);
    const actor={id:r.staff.director,role:"director",org,tenant,mfa:true};
    const evidence=new Map();
    if(config.sync)evidence.set(id,await refresh(config,id,db,readSource));
    return !releaseIssues({...config,evidence},id,item.op.edition(actor,id,item.course)).length;
  }
  async function handle({ method, path, headers, body = "" }) {
    let actor;
    try {
      headers = new Headers(headers);
      if (
        method === "POST" &&
        path === "/api/education/v2" &&
        Buffer.byteLength(body) <= 512000
      )
        return connect.transport(headers, body,config.requireRelease?pendingAllowed:undefined);
      if(method==="POST" && path==="/api/education/skillfinch-schedule"){
        authenticateWorker(config,headers.get("authorization"));
        check(Buffer.byteLength(body)<=4096);
        const input=JSON.parse(body),key=input.run,item=assigned.get(key);
        check(item&&onRoster(config,key,"tutor")&&onRoster(config,key,"director"));
        const evidence=new Map();
        if(config.sync)evidence.set(key,await refresh(config,key,db,readSource));
        const saved=db.prepare("select body from edu_editions where org=? and tenant=? and run=? order by revision desc limit 1").get(org,tenant,key);
        const course=saved?JSON.parse(saved.body):item.course;
        check(!releaseIssues({...config,evidence},key,course).length);
        authenticateWorker(config,headers.get("authorization"));
        return reply(200,exchangeSlot(db,config,input));
      }
      actor = await authenticate(config, headers.get("authorization"), send);
    } catch {
      return reply(403, { error: "Access denied" });
    }
    try {
      check(Buffer.byteLength(body) <= 512000);
      const url = new URL(path, "https://private.invalid");
      check(url.origin === "https://private.invalid");
      // Evidence is scoped to one authenticated request. A failed refresh
      // must never inherit a concurrent request's successful decision.
      const evidence=new Map(),scope={...config,evidence};
      if(config.sync){
        const key=url.pathname.split("/")[2];
        const keys=url.pathname==="/runs" && actor.role==="learner" ? [...assigned.keys()] : [key];
        for(const k of keys){
          const entry=assigned.get(k);
          if(!entry || entry.staff[actor.role]!==actor.id)continue;
          if(actor.role!=="learner" && !/\/(office|live|timetable|decisions|exchange|series|scorm12|scorm2004|xapi-pack|cmi5|interchange)$/.test(url.pathname))continue;
          try{evidence.set(k,await refresh(config,k,db,readSource))}catch{}
        }
      }
      const mine = ([key,item]) => {
        if(!Object.hasOwn(item.staff,actor.role)||item.staff[actor.role]!==actor.id)return false;
        if(actor.role!=="learner")return onRoster(config,key,actor.role);
        if(!config.requireRelease)return true;
        const state=item.op.view(actor,key);
        return Boolean(state && !["draft","reviewed"].includes(state.phase) &&
          releaseIssues(scope,key,item.op.edition(actor,key,item.course)).length===0);
      };
      if (method === "GET" && url.pathname === "/runs")
        return reply(200, {
          role: actor.role,
          runs: [...assigned].filter(mine).map(([id, r]) => ({
            id,
            market: r.market,
            ...(org==="unipathway" && config.timetableKey && config.runs[id].scheduleLecture &&
              ["director","tutor"].includes(actor.role) ? {scheduleLecture:config.runs[id].scheduleLecture}:{}),
            title: r.course.title,
            phase: r.op.view(actor, id)?.phase || "unstarted",
            ...(["director", "finance"].includes(actor.role)
              ? {
                  reviews: [
                    ...new Set(
                      accounts
                        .view(id, actor)
                        .fees.filter(
                          (f) =>
                            f.balance > 0 &&
                            ![
                              "Upcoming",
                              "Grace period",
                              "Await funder response",
                            ].includes(f.next),
                        )
                        .map((f) => f.next),
                    ),
                  ],
                }
              : {}),
          })),
        });
      const [, root, id, ...parts] = url.pathname.split("/"),
        run = assigned.get(id);
      if (root !== "runs" || !run || !mine([id, run]))
        return reply(403, { error: "Access denied" });
      const { op, registration, market } = run,
        course = op.edition(actor, id, run.course),
        route = parts.join("/");
      const view = op.view(actor, id);
      if(route==="lab-activity"&&method==="POST"){
        check(actor.role==="learner"&&view?.phase==="studying")
        const unit=attempt(db,actor,registration,course.classes.map(c=>c.content.slides.length)).get().current
        check(accounts.access(id,actor,unit))
        recordEvent(db,actor,registration,'lab.'+(unit+1),'attempted')
        return reply(200,{saved:true})
      }
      if(route==="live"){
        check(config.requireRelease && (method==="GET"||method==="POST") && !releaseIssues(scope,id,course).length);
        const snapshot=live(id,actor,course,view?.phase,method==="POST"?JSON.parse(body):undefined)
        if(method==="POST"&&actor.role==="learner")recordEvent(db,actor,registration,'live.signal.'+snapshot.lesson+'.'+snapshot.position,'answered')
        return reply(200,snapshot);
      }
      if(route==="timetable"){
        check(method==="GET"||method==="POST");
        const verify=()=>mine([id,run]) && ["planned","studying"].includes(op.view(actor,id)?.phase)
          && releaseIssues(scope,id,op.edition(actor,id,run.course)).length===0;
        return reply(200,await timetable({config,db,actor,id,authorization:headers.get("authorization"),
          send,command:method==="POST"?JSON.parse(body):undefined,verify}));
      }
      if (
        method === "GET" &&
        ["scorm2004", "scorm12", "series","cmi5","xapi-pack","interchange"].includes(route)
      ) {
        check(
          ["author", "reviewer", "director"].includes(actor.role) &&
            view &&
            !["draft", "unstarted"].includes(view.phase),
        );
        if(config.requireRelease)check(!releaseIssues(scope,id,course).length);
        const bytes =
          route==="interchange" ? (await buildSet(course,bankFor(org,runs[id].plan,config.faDraft))).bytes :
          route==="cmi5"||route==="xapi-pack" ? await activityPack(course,route==="cmi5"?route:"xapi") :
          route === "series"
            ? await sequencePackage(course)
            : await packCourse(course, route);
        return new Response(bytes, {
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": 'attachment; filename="' + route + '.zip"',
            "Cache-Control": "no-store",
          },
        });
      }
      if (route === "review-batch" && method === "GET")
        return reply(200, reviewBatch(config, actor, accounts));
      if (route === "payroll" && method === "GET") {
        check(["director", "finance"].includes(actor.role));
        const lines = [];
        for (const [key, r] of [...assigned].filter(mine)) {
          const info = accounts.view(key, actor);
          for (const line of info.timesheets.filter((x) => x.approved)) {
            const terms = config.staffTerms?.[r.staff.tutor];
            const valid = verifiedPay(terms, info.currency, line);
            lines.push({
              run: key,
              tutor: r.staff.tutor,
              lesson: line.lesson,
              currency: info.currency,
              minutes: line.minutes,
              minor: line.minor,
              verified: valid,
              approval: line.approved,
            });
          }
        }
        return reply(200, { lines });
      }
      if (route === "office") {
        if (method === "GET") {
          const info = recordSummary(db,config,id,actor,view,accounts.view(id,actor));
          
          if(["assessor","moderator","director"].includes(actor.role)&&view){
            info.competencies=course.classes.map(({ids},n)=>({lesson:n+1,objective:ids.map(k=>course.outcomes[k]).join(" · "),observed:info.actions.some(x=>x.kind==="competence"&&x.lesson===n+1&&x.closed),confirmed:!!info.modules?.some(x=>x.lesson===n+1&&x.confirmed)}));
          }
          if(actor.role==="director"){
            info.centre=centreReport([...assigned].filter(mine).map(([key,item])=>({
              id:key,academic:item.op.view(actor,key),office:key===id?info:accounts.view(key,actor)
            })));
          }
          if(info.threads)info.slideCount=course.count;
          const held=config.requireRelease&&releaseIssues(scope,id,course).length;
          info.classroom=held?[]:resources(config,id,actor,view,accounts.access);
          if(!held && ["learner","tutor"].includes(actor.role) && view?.phase==="studying")
            info.poll=poll(id,actor,view,course);
          if (actor.role==="tutor" && held) info.deliveryHeld=true;
          if(config.sync && actor.role==="reviewer")
            info.checks=releaseIssues(scope,id,course);
          if (actor.role === "director") {
            info.checks = commissioning({
              ...config,
              runs: { [id]: config.runs[id] },
            }, view).issues;
            info.checks.push(...releaseIssues(scope,id,course));
            if (view?.phase === "decision")
              info.externalReady = reviewed(config, id, view);
          }
          return reply(200, info);
        }
        if (method === "POST")
          {
            const input=JSON.parse(body);
            if(config.requireRelease&&["pollOpen","pollVote"].includes(input.action))
              check(!releaseIssues(scope,id,course).length);
            if(["pollOpen","pollVote","pollClose"].includes(input.action))
              return reply(200,poll(id,actor,view,course,input));
            return reply(200, accounts.apply(id, actor, input, view && {...view,slideCount:course.count}));
          }
      }
      if (route === "exchange") {
        if (method === "POST") {
          check(!releaseIssues(scope,id,course).length);
          connect.release(actor, id);
        }
        try {
          return reply(200, connect.status(id, actor));
        } catch {
          return reply(200, { state: "Binding unavailable" });
        }
      }
      if (route === "assessment" && method === "POST")
        return reply(200, exam(id, actor, view?.phase, JSON.parse(body)));
      if (method === "GET" && !route){
        if(org==="skillfinch"&&view&&["learner","director","registrar","tutor"].includes(actor.role)){
          if(actor.role==="director"&&config.requireRelease&&view.phase==="studying")
            view.cancellable=(runs[id].skillfinch??[]).filter(x=>x.active&&Date.parse(x.expires)>Date.now()).map(x=>x.lesson);
        }
        if (view?.editions?.length > 1 && ["author", "reviewer"].includes(actor.role))
          view.lessonChanges = lessonChanges(run.course, course);
        if(view?.phase==="studying"&&actor.role==="tutor"){
          const topics=exam(id,actor,view.phase,{action:"preparation"});
          const missed=course.classes.flatMap(({ids,content},index)=>ids.some(n=>topics.includes(course.outcomes[n]))?[{index,content}]:[]);
          if(missed.length){
            const first=missed[0];
            view.feedback="Tutor preparation · Revisit lessons "+missed.map(x=>x.index+1).join(", ")+". Start with "+first.content.title+". "+first.content.activity;
          }
        }
        return reply(200, { role: actor.role, market, view });
      }
      if (
        method === "GET" &&
        route === "curriculum" &&
        ["author", "reviewer"].includes(actor.role)
      )
        return reply(200, course);
      if (method === "POST" && route === "decisions") {
        const { action, revision, request, payload } = JSON.parse(body);
        check(
          payload &&
            typeof payload === "object" &&
            !Array.isArray(payload) &&
            !Object.hasOwn(payload, "course"),
        );
        if(action==="cancelSkillFinchClass"){
          check(org==="skillfinch" && actor.role==="director" && config.requireRelease &&
            !releaseIssues(scope,id,course).length && typeof payload.reason==="string" &&
            payload.reason.trim().length>=10 && payload.reason.length<=300);
          const r=runs[id],m=r.skillfinch?.find(x=>x.lesson===payload.lesson);
          check(m);
          const result=exchangeSlot(db,config,{run:id,tenant,registration:r.registration,trainer:r.staff.tutor,
            course:m.course,organisation:m.organisation,session:m.session,lesson:m.lesson,action:"cancel",
            previous:payload.previous,request,revision,reason:payload.reason.trim()},actor.id);
          return reply(200,{applied:result.revision,view:op.view(actor,id)});
        }
        if (action === "close" && view?.phase !== "closed") {
          check(reviewed(config, id, view));
          check(
            !accounts.view(id, actor).incidents?.some((x) => !x.resolution),
          );
        }
        if(action==="review" && view?.phase==="draft"){
          const threads=accounts.view(id,actor).threads;
          check(threads && threads.every(x=>x.closed));
        }
        if (action === "draft") payload.course = run.course;
        if (["editLesson", "restoreEdition"].includes(action)) {
          check(!Object.hasOwn(payload, "base"));
          payload.base = run.course;
        }
        // A bound weekly class can only be booked or moved through the institutional review path.
        const schedules = ["session","moveSession"].includes(action);
        if(schedules && org==="unipathway" && config.runs[id].scheduleLecture)check(false);
        if(action==="enrol" || schedules)check(!releaseIssues(scope,id,course).length);
        if(["tdMove","tdCancel","tdDecline"].includes(action)){
          const proof=headers.get("x-td-plan");
          check(typeof config.tdPlanKey==="string" && /^[a-f0-9]{64}$/.test(config.tdPlanKey) &&
            typeof proof==="string" && /^[a-f0-9]{64}$/.test(proof) &&
            timingSafeEqual(Buffer.from(config.tdPlanKey),Buffer.from(proof)) &&
            org==="traindirekt" && config.requireRelease===true && config.runs[id].trainDirektReview===true &&
            actor.role==="tutor" && config.planning && !releaseIssues(scope,id,course).length);
        }
        if (action === "enrol" && config.runs[id].requireAdmission === true)
          check(accounts.view(id, actor).admission === "accepted");

        if (action === "budget")
          check(
            payload.currency === { UK: "GBP", PK: "PKR", DE: "EUR" }[market],
          );
        let approval;
        if(config.sync && action==="review" && view?.phase==="draft"){
          const e=evidence.get(id);
          check(e && actor.role==="reviewer");
          approval={reviewer:actor.id,decision:request,event:e.central[0].event_id,registration,approved:true};
          evidence.set(id,{...e,local:approval});
          check(!releaseIssues(scope,id,course).length);
        }
        const applied = op.apply(actor, id, request, revision, action, payload,approval);
        return reply(200, { applied, view: op.view(actor, id) });
      }
      if (
        actor.role !== "learner" ||
        !["studying", "assessing", "decision", "closed"].includes(view?.phase)
      )
        return reply(403, { error: "Access denied" });
      const session = attempt(
        db,
        actor,
        registration,
        course.classes.map((c) => c.content.slides.length),
      );
      if (route === "study" || route === "sequence") {
        // Preserve work saved before the first deployment of fee review.
        session.get().units.forEach((unit, i) => {
          if (unit.completion_status !== "not attempted")
            accounts.remember(id, actor, i);
        });
      }
      if (method === "GET" && route === "study") {
        const state = session.get(),
          lesson = learner(course);
        if (!accounts.access(id, actor, state.current, true))
          return reply(200, { restricted: true });
        lesson.classes = [lesson.classes[state.current]];
        return reply(200, { course: lesson, attempt: state });
      }
      if (
        route === "sequence" &&
        method === "POST" &&
        view.phase === "studying"
      ) {
        const input = JSON.parse(body);
        const dest =
          input.current +
          (input.move === "continue" ? 1 : input.move === "previous" ? -1 : 0);
        check(accounts.access(id, actor, dest));
        const saved=session.commit(input);
        db.prepare("INSERT OR REPLACE INTO study_activity VALUES(?,?,?)").run(id,actor.id,Date.now());
        return reply(200,saved);
      }
      if (method !== "GET" && view.phase !== "studying")
        return reply(409, { error: "Attempt locked" });
      if (route === "xapi/activities/state")
        return session.document(method, url.searchParams, headers, body);
      if (route === "xapi/statements") {
        const params = url.searchParams;
        check(
          [...params.keys()].every(
            (k) =>
              ["statementId", "registration"].includes(k) &&
              params.getAll(k).length === 1,
          ),
        );
        if (method === "GET" && !params.has("statementId"))
          check(params.get("registration") === registration);
        if (method !== "GET") {
          const data = JSON.parse(body);
          for (const record of Array.isArray(data) ? data : [data])
            check(
              record?.context?.registration === registration &&
                record.object?.id === session.get().activity,
            );
        }
        const res = learningStore(
          db,
          actor,
        )({
          org,
          tenant,
          method,
          path: "/statements" + url.search,
          headers,
          body,
        });
        if (
          method === "GET" &&
          params.has("statementId") &&
          res.ok &&
          (await res.clone().json()).context.registration !== registration
        )
          return reply(404, {});
        return res;
      }
      return reply(404, {});
    } catch {
      return reply(409, {
        error: "Review the current revision, role, stage and supplied evidence",
      });
    }
  }
  return {
    handle,
    healthy() {
      try {
        const bound = db.prepare("select 1 from binding where slot=?");
        return [...assigned.keys()].every(id=>bound.get("run/"+id)) &&
          db.prepare("pragma journal_mode").get().journal_mode === "wal";
      } catch { return false; }
    },
    close: () => {clearInterval(timer);db.close()},
    settings: { auth: config.auth, publicKey: config.publicKey },
  };
}
export function httpService(service) {
  const files = new Map([
    ["/", ["desk.html", "text/html"]],
    ["/ai-workshop.js", ["../web/ai-workshop.js", "text/javascript"]],
    ["/desk.js", ["desk.js", "text/javascript"]],
    ["/editor.js", ["editor.js", "text/javascript"]],
    ["/live.js", ["live.js", "text/javascript"]],
    ["/workspace.js", ["workspace.js", "text/javascript"]],
    ["/desk.css", ["desk.css", "text/css"]],
    [
      "/auth.js",
      [
        "../node_modules/@supabase/supabase-js/dist/umd/supabase.js",
        "text/javascript",
      ],
    ],
  ]);
  const server = createServer(async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self' " +
          service.settings.auth,
      );
      if (req.method === "GET" && files.has(req.url)) {
        const [file, type] = files.get(req.url);
        const bytes = readFileSync(new URL(file, import.meta.url));
        res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
        res.end(bytes);
        return;
      }
      if (req.method === "GET" && req.url === "/settings") {
        check(
          /^sb_publishable_[a-zA-Z0-9_-]+$/.test(service.settings.publicKey),
        );
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(service.settings));
        return;
      }
      if (req.method === "GET" && req.url === "/health") {
        const ok = service.healthy();
        res.writeHead(ok ? 200 : 503);
        res.end(ok ? "ready" : "unavailable");
        return;
      }
      let size = 0;
      const chunks = [];
      for await (const c of req) {
        size += c.length;
        check(size <= 512000);
        chunks.push(c);
      }
      const r = await service.handle({
        method: req.method,
        path: req.url,
        headers: req.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.writeHead(400);
      res.end();
    }
  });
  server.on("close", service.close);
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.umask(0o077);
  const e = process.env;
  if(!e.EDU_LRS_URL||!e.EDU_LRS_WRITE_KEY)throw Error('Central LRS connection required')
  const svc = delivery({...runtime(e),tdPlanKey:e.TD_PLAN_KEY,lrs:{url:e.EDU_LRS_URL,key:e.EDU_LRS_WRITE_KEY}});
  httpService(svc).listen(
    Number(e.PORT || 3041),
    e.RENDER === "true" || e.EDU_BIND_ALL === "true" ? "0.0.0.0" : "127.0.0.1",
  );
}
