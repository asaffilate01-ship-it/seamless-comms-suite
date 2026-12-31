import {reviewDesk,deck,embed} from "./academic.js";
import { studio } from "./video-studio.js";
import {editionPanel} from "./editions.js";
import {production} from "./production.js";
import {operationPanel} from "./operations.js";
import { inspect } from "./inspect.js";
import { practice } from "./practice.js";
import { sessionPanel } from "./session.js";
import { manifest, compare, fork } from "./revisions.js";
import { present } from "./presenter.js";
import { assistant } from "./assistant.js";
import { equipment } from "./equipment.js";
import { schools, kinds, materials, fields, validate } from "./course.js";
const $ = (id) => document.getElementById(id),
  say = (t) => ($("status").textContent = t);
const { url, key, sso } = await (await fetch("/config")).json();
// Keep the one-time PKCE verifier across the redirect, never store bearer tokens on disk.
const transient = new Map();
const storage = {
  getItem: k => k.endsWith("-code-verifier") ? sessionStorage.getItem(k) : transient.get(k) ?? null,
  setItem: (k,v) => { if(k.endsWith("-code-verifier")) sessionStorage.setItem(k,v); else transient.set(k,v); },
  removeItem: k => { if(k.endsWith("-code-verifier")) sessionStorage.removeItem(k); else transient.delete(k); },
};
const client = window.supabase.createClient(url, key, {
  auth: {
    persistSession: Boolean(sso),
    ...(sso ? {flowType:"pkce",storage,storageKey:"oq-native-lab"} : {}),
    detectSessionInUrl: false,
    autoRefreshToken: true,
  },
});
equipment($("work"));
const showSession = sessionPanel($("sessionPanel"), download);
let factor,
  c,
  i = 0,
  j = 0,
  dirty = false,
  org;
const safe = (fn) => async (e) => {
  e?.preventDefault();
  if (document.body.inert) return;
  document.body.inert = true;
  say("");
  try {
    await fn(e);
  } catch (err) {
    say(err.message || "Please try again.");
  } finally {
    document.body.inert = false;
  }
};
const resetPractice = practice(api, safe, download);
const resetOperations=operationPanel(api,safe);
const check = ({ data, error }) => {
  if (error)
    throw Error(
      "Omniqora could not verify this request. Check your details and try again.",
    );
  return data;
};
async function api(path, data = {}, blob = false, transfer) {
  const token = check(await client.auth.getSession()).session?.access_token;
  const res = await fetch("/" + path, {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify({ org, ...data }),
  });
  if (!res.ok)
    throw Error(
      res.status === 503 && path === "cut-windows"
        ? "The Windows kit is unavailable. Ask your administrator to check the private ZIP or verify an existing copy below."
        : res.status === 503 && path === "video-library"
        ? "Private video storage is disabled. Use the staff evidence export."
        : res.status === 409
        ? "This revision has changed. Save a local copy and refresh before continuing."
        : res.status === 403
          ? "Access denied. Verify MFA and your institution grant."
          : "Unable to open this request. Check course fields or sign in again.",
    );
  if (transfer && res.body) {
    const reader = res.body.getReader();
    const chunks = [];
    let bytes = 0;
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > transfer.size) {
          await reader.cancel();
          throw Error("Unexpected download size. Retry or contact the administrator.");
        }
        chunks.push(value);
        transfer.progress(bytes);
      }
      if (bytes !== transfer.size) throw Error("Download incomplete. Check your connection and retry.");
      return new Blob(chunks, {type:"application/zip"});
    } finally {
      reader.releaseLock();
    }
  }
  return blob ? res.blob() : res.json();
}
$("credentials").onsubmit = safe(async (e) => {
  const form = e.target;
  const login = Object.fromEntries(new FormData(form));
  form.password.value = "";
  await client.auth.signInWithPassword(login).then(check);
  await challenge();
});
async function challenge() {
  $("sso").hidden=true;
  const factors = check(await client.auth.mfa.listFactors()).totp;
  factor = factors[0]?.id;
  $("credentials").hidden = true;
  $("challenge").hidden = false;
  $("exit").hidden = false;
  $("enrol").hidden = !!factor;
  if (!factor)
    say(
      "Enrol an authenticator for your Omniqora account on a private screen. Never share the QR code.",
    );
}
if (sso) {
  $("sso").hidden=false;
  $("sso").onclick=safe(async()=>{
    const redirectTo=new URL("/",location.origin);
    redirectTo.searchParams.set("sso","return");
    check(await client.auth.signInWithSSO({providerId:sso,options:{redirectTo:redirectTo.href}}));
  });
  const query=new URLSearchParams(location.search);
  if(query.get("sso")==="return"){
    const code=query.get("code");
    history.replaceState(null,"","/");
    await safe(async()=>{
      if(!code)throw Error("SSO was not completed. Sign in again.");
      check(await client.auth.exchangeCodeForSession(code));
      await challenge();
    })();
  }
}
$("enrol").onclick = safe(async () => {
  const result = check(
    await client.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Course Studio " + Date.now(),
    }),
  );
  factor = result.id;
  $("qr").src = result.totp.qr_code;
  $("qr").hidden = false;
  $("enrol").hidden = true;
});
$("challenge").onsubmit = safe(async (e) => {
  if (!factor) throw Error("Set up your authenticator first.");
  const code = e.target.otp.value;
  e.target.reset();
  check(await client.auth.mfa.challengeAndVerify({ factorId: factor, code }));
  $("qr").removeAttribute("src");
  $("qr").hidden = true;
  const orgs = await api("access");
  if (!orgs.length) throw Error("No institution assigned.");
  for (const k of orgs) $("org").add(new Option(schools[k], k));
  const wanted = new URLSearchParams(location.search).get("org");
  if (orgs.includes(wanted)) $("org").value = wanted;
  await open();
  $("login").hidden = true;
  $("work").hidden = false;
});
const discard = () => !dirty || confirm("Discard unsaved changes?");
$("exit").onclick = safe(async () => {
  if (discard()) {
    dirty = false;
    try {
      await client.auth.signOut({ scope: "local" });
    } finally {
      location.reload();
    }
  }
});
onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
let current = null,
  cloudSnapshot = "";
function localDraft() {
  current = null;
  $("cloudState").textContent =
    "File mode. Cloud storage and LMS transfer are not enabled for this institution.";
  $("cloudActions").hidden = true;
  $("revisions").replaceChildren();
  desk.clear();
}
async function cloud(action, data = {}) {
  return api("api/education/v1", { institution: org, action, data });
}
const desk=reviewDesk($("reviewDesk"),cloud,safe);
async function library() {
  desk.clear();
  const rows = await cloud("list");
  $("revisions").replaceChildren();
  desk.clear();
  for (const row of rows) {
    const b = document.createElement("button");
    b.textContent = row.title + " · Revision " + row.revision;
    b.onclick = safe(async () => {
      if (!discard()) return;
      const loaded = await cloud("read", {
        id: row.id,
        revision: row.revision,
      });
      if (loaded.revision !== row.revision)
        throw Error("Refresh the library for the current version.");
      const draft = validate(loaded.draft, true);
      if (
        draft.school !== schools[org] ||
        draft.code !== org + "-01" ||

        draft.classes.some((x, n) => x.ids.length !== 1 || x.ids[0] !== n)
      )
        throw Error("Wrong course or class format.");
      c = draft;
      cloudSnapshot = JSON.stringify(draft);
      current = { id: row.id, revision: row.revision };
      dirty = false;
      i = j = 0;
      render();
      $("cloudState").textContent = "Opened revision " + current.revision;
    });
    const auditButton=document.createElement("button");
    auditButton.textContent="Review · "+row.title;
    auditButton.onclick=safe(()=>desk.open(row));
    $("revisions").append(b,auditButton);
  }
}
$("sync").onclick = safe(library);
$("upload").onclick = safe(async () => {
  const draft = validate(c, true);
  if (

    draft.classes.some((x) => x.content.slides.some((s) => s.kind))
  )
    throw Error(
      "Save this layout as a staff file. Interactive slides require a separate export. Plain slides can be saved without resizing.",
    );
  const revision = await cloud("save", {
    ...(current || { id: crypto.randomUUID(), revision: 0 }),
    draft,
  });
  current = revision;
  cloudSnapshot = JSON.stringify(draft);
  dirty = false;
  $("cloudState").textContent = "Saved revision " + revision.revision;
  await library();
});
$("approve").onclick = safe(async () => {
  if (!current || dirty || JSON.stringify(validate(c, true)) !== cloudSnapshot)
    throw Error("Open an unchanged cloud revision for independent review.");
  if (
    !confirm(
      "Confirm content, rights and answer separation for all classes? This makes this revision available to the assigned LMS for local review.",
    )
  )
    return;
  const outcome = await cloud("approve", current);
  $("cloudState").textContent =
    outcome.delivery === "staged"
      ? "Review recorded. This revision reached the private LMS inbox for local review."
      : "Review recorded. Refresh the library to retry outstanding deliveries.";
});
async function open() {
  const next = $("org").value;
  try {
    const data = await api("template", { org: next });
    org = next;
    studio($("videoStudio"), org, api, safe, download, (draft) => {
      if (discard()) {
        fresh(draft);
        say("New private video draft. Review each class before saving.");
      }
    });
    $("ilmvero").hidden = org !== "ilmvero";
    resetPractice();
    resetOperations();
    $("inspection").textContent = "";
    localDraft();
    $("brand").textContent = schools[org];
    c = data;
    $("packs").replaceChildren();
    try {
      for (const p of await api("pilots"))
        $("packs").add(new Option(p.title, p.id));
    } catch {
      say(
        "Private teaching packs unavailable. Reopen the institution to retry.",
      );
    }
    $("pilot").disabled = !$("packs").length;
    dirty = false;
    i = j = 0;
    render();
    try {
      if ((await api("availability")).configured) {
        await library();
        $("cloudActions").hidden = false;
        $("cloudState").textContent =
          "Connected to Omniqora. Save complete classes as a new revision.";
      }
    } catch {
      localDraft();
      $("cloudState").textContent =
        "Cloud unavailable. Keep a local draft and retry later.";
    }
  } finally {
    $("org").value = org || next;
  }
}
$("org").onchange = safe(() => {
  if (discard()) return open();
  $("org").value = org;
});
function edit(parent, obj, k, label) {
  const t = document.createElement("textarea"),
    l = document.createElement("label");
  l.textContent = label || k;
  t.value = obj[k];
  t.dir = "auto";
  t.oninput = () => {
    dirty = true;
    obj[k] = t.value;
  };
  l.append(t);
  parent.append(l);
}
let pending;
function resetMap() {
  pending = null;
  $("fork").disabled = true;
  $("impact").textContent = "";
}
$("work").addEventListener("input", (e) => {
  if (e.target.id !== "compare") resetMap();
});
let currentMeasure;
function render() {
  showSession(c, i);
  const measure=editionPanel($("editionHub"),c,i,safe,download,Array.from($("org").options,o=>o.value),fresh,()=>{dirty=true;render();say("Quiz changed. Check the marking guide and slides.");});
  let timer; $("work").oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(measure===currentMeasure)measure()},300)};currentMeasure=measure;
  production($("production"),c,i,j,safe,download,()=>{dirty=true;render();say("Draft updated. Review all supporting materials before saving.");});
  resetMap();
  $("frequency").value = c.frequency;
  $("minutes").value = c.minutes;
  $("minutes").min = c.count;
  $("slideCount").value = c.count;
  $("schedule").textContent =
    c.version +
    " · " +
    c.weeks +
    " teaching week(s) · " +
    c.classes.length +
    " classes · " +
    c.classes.length * c.minutes +
    " minutes";

  $("title").value = c.title;
  $("lesson").replaceChildren(
    ...c.classes.map((r, n) => new Option(n + 1 + " · " + r.content.title, n)),
  );
  $("lesson").value = i;
  const el = $("editor"),
    l = c.classes[i].content,
    s = l.slides[j];
  el.replaceChildren();
  const card = document.createElement("section"),
    p = document.createElement("article"),
    bar = document.createElement("div");
  bar.className = "bar";
  p.className = "preview";
  for (let n = 0; n < l.slides.length; n++) {
    const b = document.createElement("button");
    b.textContent = n + 1;
    b.setAttribute("aria-pressed", String(j === n));
    b.onclick = () => {
      j = n;
      render();
    };
    bar.append(b);
  }
  function show() {
    p.replaceChildren();
    for (const [tag, value] of [
      ["h2", s.title],
      ["p", s.body],
      ["strong", s.support],
    ]) {
      const item = document.createElement(tag);
      item.textContent = value;
      p.append(item);
    }
  }
  show();
  const type = document.createElement("select");
  type.setAttribute("aria-label", "Learning interaction");
  for (const [key, label] of Object.entries(kinds))
    type.add(new Option(label, key));
  type.value = s.kind || "text";
  type.onchange = () => {
    s.kind = type.value;
    dirty = true;
  };
  const tip = document.createElement("p");
  tip.textContent =
    "Interactions appear in SCORM and interactive handouts. Support text and recall answers are public. Save as a staff file for editing.";
  function move(from, to) {
    if (from === to) return;
    l.slides.splice(to, 0, ...l.slides.splice(from, 1));
    j = to;
    dirty = true;
    render();
    $("editor").querySelector("[aria-pressed=true]").focus();
  }
  let source;
  Array.from(bar.children).forEach((btn, n) => {
    btn.draggable = true;
    btn.ondragstart = () => {
      source = n;
    };
    btn.ondragend = () => {
      source = undefined;
    };
    btn.ondragover = (e) => e.preventDefault();
    btn.ondrop = (e) => {
      e.preventDefault();
      if (Number.isInteger(source)) move(source, n);
    };
  });
  for (const d of [-1, 1]) {
    const btn = document.createElement("button");
    btn.textContent = d < 0 ? "Move earlier" : "Move later";
    btn.disabled = !l.slides[j + d];
    btn.onclick = () => move(j, j + d);
    bar.append(btn);
  }
  card.append(bar, p, tip, type);
  for (const k of fields)
    edit(card, s, k, k === "notes" ? "Private speaker notes" : k);
  card.oninput = show;
  const more = document.createElement("details"),
    summary = document.createElement("summary");
  summary.textContent = "Class outcome, resources and assessment";
  more.append(summary);
  edit(more, c.outcomes, i, "Learning outcome");
  for (const k of ["title", ...materials]) edit(more, l, k);
  el.append(card, more);
  assistant(el, {
    org,
    course: c,
    row: c.classes[i],
    slide: j,
    index: i,
    commit() {
      dirty = true;
      render();
      say("Draft updated. Review and save your changes.");
    },
  });
}
$("lesson").onchange = () => {
  i = Number($("lesson").value);
  j = 0;
  render();
};
$("title").oninput = (e) => {
  c.title = e.target.value;
  dirty = true;
};
function add() {
  if (c.classes.length >= 120) return say("Maximum 120 classes.");
  i = c.classes.length;
  j = 0;
  c.weeks = i + 1;
  c.frequency = 1;
  c.outcomes.push("");
  c.classes.push({
    ids: [i],
    focus: "",
    content: {
      ...Object.fromEntries(materials.map((k) => [k, ""])),
      title: "Class " + (i + 1),
      slides: Array.from({ length: c.count }, () => ({
        title: "",
        body: "",
        notes: "",
        support: "",
      })),
    },
  });
  dirty = true;
  render();
}
$("new").onclick = () => {
  if (discard()) {
    current = null;
    c.title = "Untitled";
    c.version = "draft";
    c.board = "Independent practice";
    c.rights = "Pending review";
    c.classes = [];
    c.outcomes = [];
    c.source = "Staff draft";
    add();
  }
};
$("add").onclick = add;
function download(b, suffix) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = org + "-" + suffix;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$("save").onclick = () => {
  download(new Blob([JSON.stringify(c)]), "staff-draft.json");
  dirty = false;
  say("Keep this file private. It contains staff answers.");
};
$("load").onchange = safe(async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || !discard()) return;
  if (file.size > 12000000) throw Error("File too large");
  const d = JSON.parse(await file.text());
  // The original private archive predates the transport code convention.
  if (["skillfinch","unipathway"].includes(org) && d.code===org+"-fa-2627" &&
      d.version===org+"-fa-2627.v1-draft" && d.count===8 && d.classes?.length===32)
    d.code=org+"-01";
  if (
    d.school !== schools[org] ||
    d.code !== c.code ||
    !Array.isArray(d.classes) ||
    !d.classes.length ||
    d.classes.length > 120 ||
    !Number.isInteger(d.frequency) ||
    d.frequency < 1 ||
    d.weeks * d.frequency !== d.classes.length ||
    !Number.isInteger(d.count) ||
    d.count < 3 ||
    d.count > 30 ||
    d.classes.length !== d.outcomes?.length ||
    !d.classes.every(
      (x, n) =>
        x.ids?.length === 1 &&
        x.ids[0] === n &&
        x.content?.slides?.length === d.count &&
        x.content.slides.every((s) =>
          fields.every((k) => typeof s[k] === "string"),
        ),
    )
  )
    throw Error("Choose a staff file from this institution.");
  current = null;
  c = validate(d,true);
  dirty = false;
  i = j = 0;
  render();
});
function fresh(draft) {
  current = null;
  c = draft;
  i = j = 0;
  dirty = true;
  render();
  $("cloudState").textContent =
    "Separate local draft. Check rights and assessment rules before review.";
}
$("pilot").onclick = safe(async () => {
  if (discard())
    fresh(validate(await api("pilot", { id: $("packs").value }), true));
});
$("resizeSlides").onclick = safe(() => {
  const n = $("slideCount").valueAsNumber;
  if (!Number.isInteger(n) || n < 3 || n > 30 || n > c.minutes)
    throw Error("Choose 3–30 slides and allow at least one minute per slide.");
  if (n === c.count) return;
  if (
    n < c.count &&
    !confirm(
      "Remove all slides after " +
        n +
        " in EVERY class of this local draft? Save a private copy first if needed.",
    )
  )
    return;
  for (const row of c.classes) {
    const slides = row.content.slides;
    slides.splice(n);
    while (slides.length < n)
      slides.push(Object.fromEntries(fields.map((k) => [k, ""])));
  }
  j = Math.min(j, n - 1);
  c.count = n;
  dirty = true;
  render();
  say(
    "Class layout changed. Complete all slides before export. Native transfer requires six plain slides.",
  );
});
$("pace").onclick = safe(() => {
  const f = $("frequency").valueAsNumber,
    m = $("minutes").valueAsNumber;
  if (
    !Number.isInteger(f) ||
    f < 1 ||
    c.classes.length % f !== 0 ||
    !Number.isInteger(m) ||
    m < c.count ||
    m > 240
  )
    throw Error(
      "Choose an equal number of classes per week and at least one minute per slide (240 minutes maximum).",
    );
  c.frequency = f;
  c.weeks = c.classes.length / f;
  c.minutes = m;
  dirty = true;
  render();
});
$("manifest").onclick = safe(() => {
  download(new Blob([JSON.stringify(manifest(c), null, 2)]), "outcomes.json");
});
$("compare").onchange = safe(async (e) => {
  resetMap();
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 500000) throw Error("Outcome map exceeds 500 KB.");
  const next = JSON.parse(await file.text());
  const report = compare(c, next);
  $("impact").textContent = [
    report.source ? "Recheck source and permissions." : "",
    report.assessment ? "Recheck exam format, timing, mocks and marking." : "",
    ...report.actions.map((x) => x.action + " · " + x.key),
    ...report.removed.map((x) => "Exclude from new edition · " + x),
    "Changed and new classes start blank. Save your original first.",
  ]
    .filter(Boolean)
    .join(" / ");
  pending = next;
  $("fork").disabled = false;
});
$("fork").onclick = safe(() => {
  if (!pending || !discard()) return;
  fresh(
    fork(c, pending, (title) => ({
      title,
      ...Object.fromEntries(materials.map((k) => [k, ""])),
      slides: Array.from({ length: c.count }, () =>
        Object.fromEntries(fields.map((k) => [k, ""])),
      ),
    })),
  );
});
for (const format of [
  "pptx",
  "class",
  "guide",
  "workbook",
  "epub", "learnerBundle", "staffBundle",
  "paper",
  "key",
  "html",
  "scorm12",
  "scorm2004",
  "scorm2004Series","xapi","cmi5","interchange",
  "ilmvero",
])
  $(format).onclick = safe(async () => {
    if(format==="interchange"&&!confirm("Includes private QTI marking guidance. Keep the outer ZIP in staff storage. Continue?"))return;
    const course = validate(c, true);
    download(
      await api("file", { course, i, format }, true),
      format === "epub" ? "textbook-draft.epub" : format.endsWith("Bundle") ? format+"-draft.zip" : format === "ilmvero" ? "Ilmvero-Review.json" : format === "class"
        ? "learner-" + (i + 1) + ".pptx"
        : format === "pptx"
          ? "class-" + (i + 1) + ".pptx"
          : format === "html"
            ? "course.html"
            : format.startsWith("scorm") || ["xapi","cmi5","interchange"].includes(format)
              ? format + "-draft.zip"
              : format + ".docx",
    );
  });
$("print").onclick = () => {
  const print = document.createElement("div");
  print.className = "print";
  for (const slide of c.classes[i].content.slides) {
    const div = document.createElement("div");
    div.textContent = [slide.title, slide.body, slide.support].join("\n\n");
    print.append(div);
  }
  document.body.append(print);
  window.print();
  print.remove();
};
$("present").onclick = () => present(c.classes[i].content, j);
$("inspectZip").onchange = safe(async (event) => {
  const input = event.target;
  const file = input.files[0];
  input.value = "";
  $("inspection").textContent = "";
  try {
    $("inspection").textContent = await inspect(file);
  } catch {
    $("inspection").textContent =
      "Unable to confirm package structure. Check the root manifest, internal launch paths and standard ZIP format (up to 32 MiB).";
  }
});
$("questionBank").onclick = safe(async () => {
  if (
    confirm(
      "This file contains the full institutional practice bank and scoring keys. Save only to private staff storage?",
    )
  )
    download(await api("question-bank", {}, true), "staff-practice-qti3.zip");
});

for(const id of ["liveExport","roomExport"])$(id).onclick=safe(async()=>{
 if(!current||dirty||JSON.stringify(validate(c,true))!==cloudSnapshot)throw Error("Open an unchanged approved revision.")
 const selected={...current}, school=org
 const approved=await cloud("live",selected)
 if(org!==school||current?.id!==selected.id||current?.revision!==selected.revision||approved.revision!==selected.revision)throw Error("Reopen the selected revision.")
 const course=validate(approved.draft,true)
 if(course.code!==school+"-01"||JSON.stringify(course)!==cloudSnapshot)throw Error("This edition changed. Reopen it.")
 const slides=deck(course),live=id==="liveExport"
 let data
 if(live){
   const source=await fetch("/classroom.html",{cache:"no-store"})
   if(!source.ok)throw Error("Classroom template unavailable")
   data=embed(await source.text(),slides)
 }else data=JSON.stringify(slides.map(({note,...slide})=>slide))
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([data],{type:live?"text/html":"application/json"}))
 a.download=live?school+"-presenter.html":"deck.json";a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 say("Staff file created. Keep the file private and share only the audience window.")
})
