import {livePanel} from './live.js';
import { practiceLab } from "./ai-workshop.js";
import { studio } from "./editor.js";
import { workspace } from "./workspace.js";
const $ = (id) => document.getElementById(id);
const body = $("body"),
  runs = $("runs"),
  status = $("status");
function add(parent, tag, text) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  parent.append(e);
  return e;
}
let api,
  busy = false;
async function request(path, body, binary = false) {
  const {
    data: { session },
  } = await api.auth.getSession();
  if (!session) throw Error();
  const res = await fetch("./runs" + path, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      Authorization: "Bearer " + session.access_token,
      ...(path.includes("/xapi/")
        ? { "X-Experience-API-Version": "1.0.3" }
        : {}),
      "Content-Type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) throw Error(res.status === 409 ? "conflict" : "unavailable");
  return binary ? res.blob() : res.json();
}
async function perform(task) {
  if (busy) return;
  busy = true;
  runs.disabled = $("reload").disabled = true;
  body.inert = true;
  status.textContent = "Checking programme…";
  try {
    await task();
    status.textContent = runs.value ? "Up to date" : "No programmes assigned";
  } catch (err) {
    if (err.message === "conflict")
      status.textContent =
        "Action declined. Check the evidence and current stage. Copy any unsaved work before refreshing.";
    else {
      body.replaceChildren();
      runs.replaceChildren();
      $("role").textContent = "";
      status.textContent =
        "Request unavailable. Check your MFA session and refresh before retrying. Confirm any previous action in the record first.";
    }
  } finally {
    busy = false;
    runs.disabled = $("reload").disabled = false;
    body.inert = false;
  }
}
const rules = [
  ["reviewer","reviewed enrolled planned studying assessing decision","withdrawReview","Withdraw approval and block learner access",""],
  ["author", "unstarted", "draft", "Prepare draft", ""],
  [
    "reviewer",
    "draft",
    "review",
    "Record independent review",
    "rights accuracy assessment accessibility mapping",
  ],
  [
    "registrar",
    "reviewed",
    "enrol",
    "Register learner",
    "route consent eligibility supportReview tutorCheck",
  ],
  [
    "finance",
    "enrolled",
    "budget",
    "Record approved budget",
    "minor authority provider offer period",
  ],
  [
    "finance",
    "planned studying assessing decision",
    "payment",
    "Record payment evidence",
    "minor reference",
  ],
  [
    "finance",
    "planned studying assessing decision",
    "refund",
    "Record refund evidence",
    "minor reference",
  ],
  [
    "tutor",
    "planned studying",
    "session",
    "Schedule lesson",
    "lesson mode room start",
  ],
  ["tutor", "studying", "attend", "Confirm attendance", "lesson evidence"],
  ["learner", "studying", "submit", "Submit coursework", "work evidence"],
  [
    "assessor",
    "submitted returned",
    "mark",
    "Record criterion marks",
    "marks fullReview",
  ],
  ["moderator", "marked", "return", "Return for marking", ""],
  ["moderator", "marked", "confirm", "Confirm moderated marks", ""],
  ["learner", "decision", "appeal", "Request independent review", ""],
  ["learner", "decision", "acknowledge", "Acknowledge reviewed result", ""],
  ["appealReviewer", "appealed", "uphold", "Uphold assessment", ""],
  ["appealReviewer", "appealed", "reassess", "Request reassessment", ""],
  ["director", "decision", "close", "Record board decision and close", "board"],
];
const labels = {
  minor: "Amount",
  start: "Start in your local time",
  lesson: "Lesson number",
  marks: "Criterion marks, four integers from 0 to 2 separated by commas",
  fullReview: "I have reviewed the full submission",
  reason: "Decision and supporting reason",
  tutorCheck: "Tutor check",
  supportReview: "Support review",
  work: "Your response",
};
const choices = {
  to: [
    "author",
    "reviewer",
    "registrar",
    "finance",
    "tutor",
    "learner",
    "assessor",
    "moderator",
    "appealReviewer",
    "director",
  ],
  route: ["private", "employer", "adult", "apprenticeship", "public"],
  mode: ["classroom", "live", "recorded", "self-study"],
};
function formFor(role, view, market, base) {
  for (const [owner, phases, action, title, fields] of [
    ...rules,
    [
      role,
      "draft reviewed enrolled planned studying assessing decision",
      "message",
      "Add a private message",
      "to",
    ],
  ]) {
    if (
      (action==="withdrawReview" && !view.releaseActive) ||
      role !== owner ||
      !phases
        .split(" ")
        .includes(
          action !== "message" &&
            ["assessor", "moderator", "appealReviewer"].includes(role)
            ? view.stage
            : view.phase,
        )
    )
      continue;
    const panel = add(body, "details");
    add(panel, "summary", title);
    const form = add(panel, "form");
    const currency = { UK: "GBP", DE: "EUR", PK: "PKR" }[market];
    if (role === "finance" && action !== "message")
      add(
        form,
        "p",
        currency + " · Records evidence only. No funds are transferred.",
      );
    for (const k of (fields + " reason").trim().split(" ")) {
      const l = add(
        form,
        "label",
        (action==="message" && k==="reason" ? "Private message" : labels[k]) || k[0].toUpperCase() + k.slice(1) + " reference",
      );
      const field = add(
        l,
        choices[k]
          ? "select"
          : ["reason", "work"].includes(k)
            ? "textarea"
            : "input",
      );
      field.name = k;
      field.required = true;
      if (choices[k])
        for (const v of choices[k].filter((x) => k !== "to" || x !== role))
          add(field, "option", v);
      else if (k === "fullReview") field.type = "checkbox";
      else if (k === "start") field.type = "datetime-local";
      else if (k==="minor") { l.firstChild.textContent="Amount · "+currency; moneyField(field,currency,action==="budget"); }
      else if (k==="lesson") {
        field.type = "number";
        field.min = k === "lesson" ? 1 : 0;
      } else if (k === "marks") field.pattern = "[0-2](, *[0-2]){3}";
      else if (["reason", "work"].includes(k)) {
        field.minLength = 4;
        field.maxLength = 1200;
      } else {
        field.pattern = "[A-Za-z0-9_\\-]{1,80}";
        field.title = "Letters, numbers, underscores and hyphens only";
      }
    }
    let plannedDates;
    let key = crypto.randomUUID();
    if (action === "session") {
      const repeat = add(
        add(
          form,
          "label",
          "Weekly lessons including this session · browser local time",
        ),
        "input",
      );
      repeat.type = "number";
      repeat.name = "repeat";
      repeat.min = 1;
      repeat.max = view.lessons;
      repeat.value = 1;
      repeat.required = true;
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const choices = add(form, "div");
      form.prepend(choices);
      add(choices, "p", "Times in " + zone + ". Suggestions cover the first session only. All dates are checked on submission.");
      const { start, room, mode, lesson } = form.elements;
      const booked = new Set((view.sessions || []).map(slot => slot.lesson));
      lesson.max = view.lessons;
      for (const option of view.options || []) {
        const date = new Date(option.start);
        const local = new Date(option.start - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
        // datetime-local cannot distinguish the second instance of a repeated hour.
        if (new Date(local).getTime() !== option.start) continue;
        const button = add(add(choices,"p"), "button", "Use " + date.toLocaleString() + " · " + option.room + " · " + option.mode);
        button.type = "button";
        button.onclick = () => {
          start.value = local;
          room.value = option.room;
          mode.value = option.mode;
          if (!lesson.value) {
            for (let n=1; n<=view.lessons; n++) if (!booked.has(n)) { lesson.value=n; break; }
          }
          start.dispatchEvent(new Event("input", {bubbles:true}));
          lesson.focus();
        };
      }
      const preview = add(form, "output");
      preview.setAttribute("aria-live","polite");
      function schedule() {
        const date = new Date(start.value);
        const count = repeat.valueAsNumber;
        const first = lesson.valueAsNumber;
        repeat.setCustomValidity("");
        preview.textContent = "";
        if (!Number.isFinite(+date) || !Number.isInteger(first) || first<1 ||
            !Number.isInteger(count) || count<1 || count>view.lessons) return [];
        const dates = [];
        for (let i=0; i<count; i++) {
          const slot = new Date(date);
          slot.setDate(date.getDate()+i*7);
          const message = first+i>view.lessons ? "This series exceeds the course length."
            : booked.has(first+i) ? "Lesson "+(first+i)+" is already scheduled."
            : slot.getHours()!==date.getHours() || slot.getMinutes()!==date.getMinutes() ||
              date.getHours()!==Number(start.value.slice(11,13)) || date.getMinutes()!==Number(start.value.slice(14,16))
              ? "Choose a valid local time across the clock change." : "";
          if (message) {
            repeat.setCustomValidity(message);
            preview.textContent = message;
            return [];
          }
          dates.push(+slot);
        }
        preview.textContent = dates.map((ms,i)=> "Lesson "+(first+i)+" · "+new Date(ms).toLocaleString()).join(" / ");
        return dates;
      }
      form.addEventListener("input",schedule);
      form.addEventListener("change",schedule);
      plannedDates = schedule;
    }
    add(form, "button", title);
    form.oninput = () => {
      key = crypto.randomUUID();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (role === "finance" && action !== "message")
        payload.currency = currency;
      if (payload.start) {
        payload.dates = plannedDates();
        if (!payload.dates.length) { form.reportValidity(); return; }
        payload.start = payload.dates[0];
        delete payload.repeat;
      }
      if (payload.marks) {
        payload.marks = payload.marks.split(",").map(Number);
        payload.fullReview = true;
      }
      for (const k of ["minor", "lesson"])
        if (k in payload) payload[k] = k==="minor" ? minorUnits(payload[k]) : Number(payload[k]);
      if (!confirm(title + (payload.minor!=null?" · "+currency+" "+(payload.minor/100).toFixed(2):"") + "? This decision will be recorded.")) return;
      perform(async () => {
        await request(base + "/decisions", {
          action,
          request: key,
          revision: view.revision,
          payload,
        });
        await refresh();
      });
    };
  }
}
async function lesson(base) {
  const study = await request(base + "/study");
  if (study.restricted) {
    add(
      body,
      "p",
      "New lessons are on hold following review. Use My fees and support or message the registrar.",
    );
    return;
  }
  const { attempt: a, course } = study;
  const unit = a.units[a.current],
    l = course.classes[0],
    slides = l.slides;
  let page = Number(unit.location.split(".")[1]);
  const panel = add(body, "section");
  body.insertBefore(panel, body.children[1] || null);
  const exportLog = add(body, "button", "Download my xAPI activity");
  exportLog.onclick = () =>
    perform(async () => {
      const blob = await request(
        base +
          "/xapi/statements?registration=" +
          encodeURIComponent(a.registration),
        undefined,
        true,
      );
      const anchor = document.createElement("a");
      anchor.download = "my-activity.json";
      anchor.href = URL.createObjectURL(blob);
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    });
  function draw() {
    panel.replaceChildren();
    const bar = add(panel, "progress");
    bar.value = a.progress;
    bar.max = 1;
    bar.setAttribute("aria-label", "Programme progress");
    add(
      panel,
      "p",
      "Lesson " +
        (a.current + 1) +
        " of " +
        a.units.length +
        " · Slide " +
        (page + 1) +
        " of " +
        slides.length,
    );
    add(panel, "h2", slides[page].title);
    add(panel, "p", slides[page].body);
    add(panel, "small", slides[page].support);
    const nav = add(panel, "nav");
    function go(label, target, move, done = false) {
      add(nav, "button", label).onclick = () =>
        perform(async () => {
          const complete = done || unit.completion_status === "completed";
          const values = {
            location: "0." + target,
            suspend_data: JSON.stringify({
              i: 0,
              j: target,
              done: complete ? [0] : [],
            }),
            completion_status: complete ? "completed" : "incomplete",
            progress_measure: complete ? 1 : 0,
            exit: complete ? "" : "suspend",
          };
          const result = await request(base + "/sequence", {
            revision: a.revision,
            current: a.current,
            move,
            values,
          });
          if (move !== "stay" || done) {
            panel.remove();
            detail.remove();
            await lesson(base);
            return;
          }
          page = target;
          a.revision = result.revision;
          draw();
        });
    }
    if (page > 0) go("Previous", page - 1, "stay");
    else if (a.current) go("Previous lesson", page, "previous");
    if (page < slides.length - 1) go("Next slide", page + 1, "stay");
    else if (a.current < a.units.length - 1)
      go("Finish and continue", page, "continue", true);
    else if (!a.complete) go("Finish study", page, "stay", true);
    else add(nav, "b", "Study complete");
  }
  draw();
  const detail = add(body, "details");
  panel.after(detail);
  add(detail, "summary", "Handout and coursework");
  for (const key of [
    "explanation",
    "workedExample",
    "activity",
    "lab",
    "quiz",
    "homework",
    "reading",
  ])
    add(detail, "p", l[key]);
  const logLab=add(detail,"button","Record lab participation")
  logLab.onclick=()=>perform(async()=>{await request(base+"/lab-activity",{});logLab.textContent="Lab participation recorded";logLab.disabled=true})
  if (l.lab?.startsWith("[AI:")) {
    const experiment = add(detail, "div");
    const notes = add(add(detail, "label", "Local experiment log · copy before leaving"), "textarea");
    notes.readOnly = true;
    practiceLab(experiment, l.lab, line => {
      notes.value += line + "\n";
    });
  }
}
async function refresh() {
  body.replaceChildren();
  if (!runs.value) return;
  const base = "/" + runs.value;
  const { role, market, view: row } = await request(base);
  if (["finance", "director"].includes(role)) {
    const list = await request("");
    const entries = list.runs.filter((x) => x.reviews?.length);
    const queue = add(body, "details");
    add(
      queue,
      "summary",
      "Fee and funding reviews · " + entries.length + " programmes",
    );
    if (!entries.length)
      add(queue, "p", "No outstanding reviews for assigned programmes.");
    for (const item of entries) {
      const jump = add(
        queue,
        "button",
        item.title +
          " · " +
          item.id.slice(0, 8) +
          " · " +
          item.reviews.join(", "),
      );
      jump.disabled = item.id === runs.value;
      jump.onclick = () =>
        perform(async () => {
          runs.value = item.id;
          await refresh();
        });
    }
  }
  const view = row || { phase: "unstarted", revision: 0 };
  const panel = add(body, "section");
  add(
    panel,
    "p",
    market + " · " + view.phase + " · Revision " + view.revision,
  ).className = "stage";
  add(panel, "h2", row?.title || "Awaiting first draft");
  if (row)
    add(
      panel,
      "p",
      view.completed + " of " + view.lessons + " attendances confirmed",
    );
  for (const slot of view.sessions || [])
    add(
      panel,
      "p",
      "Lesson " +
        slot.lesson +
        " · " +
        new Date(slot.start).toLocaleString() +
        " · " +
        slot.mode +
        " · " +
        slot.room,
    );
  if (view.budget != null)
    add(
      panel,
      "p",
      "Budget " +
        view.budget / 100 +
        " " +
        view.currency +
        " · Received net " +
        view.net / 100 +
        " " +
        view.currency,
    );
  if (view.log?.length) {
    const log = add(panel, "details");
    add(log, "summary", "Decision history");
    for (const event of view.log)
      add(
        log,
        "p",
        event.revision +
          " · " +
          event.action +
          " · " +
          new Date(event.at).toLocaleString(),
      );
  }

  if (view.work) add(panel, "p", view.work);
  if (view.rubric) add(panel, "p", view.rubric);
  if (view.marks)
    add(panel, "p", "Criterion marks · " + view.marks.join(" / "));
  if (view.feedback) add(panel, "p", view.feedback);
  if (view.transcript)
    add(
      panel,
      "p",
      view.transcript.total +
        " / " +
        view.transcript.maximum +
        " · " +
        view.transcript.notice,
    );
  if (["author","reviewer","director"].includes(role)&&!["draft","unstarted"].includes(view.phase)){
    const tools=add(body,"details")
    add(tools,"summary","Reviewed LMS exports")
    for(const [code,title] of [["cmi5","cmi5"],["xapi-pack","xAPI"],["interchange","Staff bundle · includes private assessment keys"]]){
      add(tools,"button",title).onclick=()=>perform(async()=>{
        if(code==="interchange"&&!confirm("Keep this ZIP and all scoring keys in private staff storage. Continue?"))return
        const url=URL.createObjectURL(await request(base+"/"+code,undefined,true))
        const a=document.createElement("a");a.href=url;a.download=code+".zip";a.click()
        setTimeout(()=>URL.revokeObjectURL(url),30000)
      })
    }
  }
  if (["author", "reviewer"].includes(role)) {
    const c = await request(base + "/curriculum");
    studio({ add, body, view, c, role, perform, base, request, refresh });
    for (const l of c.classes) {
      const d = add(body, "details");
      add(d, "summary", l.content.title);
      add(d, "p", l.ids.map((i) => c.outcomes[i]).join(" · "));
      for (const slide of l.content.slides) {
        add(d, "h3", slide.title);
        add(d, "p", slide.body);
        add(d, "p", slide.notes);
      }
      for (const k of ["quiz", "answer", "homework", "rubric", "markScheme"])
        add(d, "p", l.content[k]);
    }
  }
  if (["learner","tutor"].includes(role)&&["planned","studying"].includes(view.phase))
    livePanel({add,body,role,request,base});
  if (role === "learner" && view.phase === "studying") await lesson(base);
  formFor(role, view, market, base);
  await workspace({ add, request, perform, refresh, body, role, view, base });
}
async function load() {
  body.replaceChildren();
  runs.replaceChildren();
  $("role").textContent = "";
  const config = await (
    await fetch("./settings", { cache: "no-store" })
  ).json();
  api ??= window.supabase.createClient(config.auth, config.publicKey, {
    auth: { detectSessionInUrl: false },
  });
  if (!window.deskListening) {
    window.deskListening = true;
    api.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        body.replaceChildren();
        runs.replaceChildren();
        $("role").textContent = "";
        status.textContent = "Signed out";
      }
    });
  }
  const list = await request("");
  $("role").textContent = list.role;
  for (const x of list.runs)
    add(runs, "option", x.title + " · " + x.id.slice(0, 8)).value = x.id;
  await refresh();
}
runs.onchange = () => perform(refresh);
$("reload").onclick = () => perform(load);
perform(load);



// Keep money as decimal text until submission. Never round a floating-point input.
function minorUnits(text) {
  if (!/^[0-9]{1,8}([.,][0-9]{1,2})?$/.test(text)) throw Error("conflict");
  const [whole, fraction = ""] = text.split(/[.,]/);
  return Number(whole + fraction.padEnd(2, "0"));
}
function moneyField(input, currency, allowZero) {
  input.type="text";
  input.inputMode="decimal";
  input.pattern="[0-9]{1,8}([.,][0-9]{1,2})?";
  input.placeholder=currency==="EUR"?"120,00":"120.00";
  const output=document.createElement("output");
  output.setAttribute("aria-live","polite");
  input.after(output);
  input.addEventListener("input",()=>{
    input.setCustomValidity("");
    output.textContent="";
    if(!input.value)return;
    try{
      const minor=minorUnits(input.value);
      if((!allowZero && !minor)||minor>=1000000000)throw Error();
      output.textContent=new Intl.NumberFormat(currency==="EUR"?"de-DE":"en-GB",{style:"currency",currency}).format(minor/100);
    }catch{
      output.textContent="Enter an amount below 10 million with up to two decimals. Omit thousands separators.";
      input.setCustomValidity(output.textContent);
    }
  });
}

