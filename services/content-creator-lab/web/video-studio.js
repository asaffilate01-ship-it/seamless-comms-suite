import { cutPanel } from "./cut.js";
import { changeReview, intake, technique } from "./factory.js";
import { lesson } from "./course.js";
import { align, canonical, draft, parseTrack, time } from "./evidence.js";
import { labs, workshopLesson, practiceLab } from "./ai-workshop.js";
import { runLocal } from "./device.js";
export function studio(root, org, api, safe, download, apply) {
  const sources = [];
  let rows = [],
    snapshot = "";
  root.innerHTML = `<details><summary>Video studio and AI labs</summary>
 <p>Compare permitted material before writing a new private draft. Local footage stays on your device. YouTube links request captions only. Do not enter personal data. Search and matching use literal words, not factual verification.</p>
 <h2>1. Collect evidence</h2>
 <label>Rights or permission reference<input data-k="rights" maxlength="300"></label>
 <label><input type="checkbox" data-k="permit"> I can use this material and retain extracts for this institution.</label>
 <div class="bar"><label>YouTube link<input type="url" data-k="url" placeholder="https://youtu.be/…"></label>
 <label>Caption language<input data-k="lang" value="en" maxlength="12"></label><button data-k="get">Fetch captions</button></div>
 <div data-k="factory"></div>
 <label>Or choose VTT, SRT or processed media JSON files<input type="file" multiple data-k="files" accept=".vtt,.srt,.json"></label>
 <p>Use matching track names without personal identifiers. Choose up to 12 sources. Each file must be under 4 MB. For local speech and frame extraction use the staff intake tool.</p>
 <div data-k="sources"></div>
 <details class="cut-desk"><summary>Omniqora Cut · prepare local clips</summary>
 <div class="cut-hero">
   <div class="cut-intro">
     <span class="cut-kicker">Private workstation &nbsp; / &nbsp; Windows x64</span>
     <h3>Omniqora Cut</h3>
     <p>Turn a recording into lesson clips, chapter plans and study frames. Your footage stays on the PC.</p>
     <button type="button" data-k="cut-windows"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>Download Windows kit</button>
     <span class="cut-spec">86 MiB ZIP &nbsp; · &nbsp; Requires Python 3.12 x64</span>
     <progress data-k="cut-meter" aria-label="Windows kit download" hidden></progress>
     <p data-k="cut-result" role="status"></p>
   </div>
   <div class="cut-monitor">
     <div class="cut-legend"><strong>Stereo rehearsal</strong><span>00:30</span></div>
     <div class="cut-wave" aria-hidden="true"><i></i><i></i><i></i></div>
     <div class="cut-markers" role="group" aria-label="Inspect demo cue">
       <button type="button" data-k="cut-left" aria-pressed="true">00:00 <b>Left</b></button>
       <button type="button" data-k="cut-right" aria-pressed="false">00:10 <b>Right</b></button>
       <button type="button" data-k="cut-both" aria-pressed="false">00:20 <b>Both</b></button>
     </div>
     <p data-k="cut-cue" aria-live="polite">In the demo, listen for pulses in the left ear only during the first 10 seconds.</p>
   </div>
 </div>
 <div class="cut-setup">
   <div><span class="cut-kicker">01 &nbsp; Install</span><h4>Extract all files</h4>Open <code>START-HERE.html</code>. Run <code>Run-Checks.cmd</code> and confirm all 20 checks pass.</div>
   <div><span class="cut-kicker">02 &nbsp; Rehearse</span><h4>Check the hardware</h4>Run <code>Start-Here.cmd</code> and press Enter. Use the demo and Windows checklist to test picture and sound.</div>
   <div><span class="cut-kicker">03 &nbsp; Edit</span><h4 data-k="cut-name"></h4>Restart in this school’s protected Windows profile. Enter the key below.
     <div class="cut-key"><strong data-k="cut-school"></strong><button type="button" data-k="cut-copy">Copy key</button></div><span data-k="cut-copied" role="status"></span>
   </div>
 </div>
 <details><summary>Already have the Windows ZIP?</summary>
 <label>Check an existing copy on this device without uploading it.
 <input type="file" data-k="cut-verify" accept=".zip"></label>
 <p role="status" data-k="cut-verified"></p></details>
 <div class="cut-plan"><h3>Prepare a private chapter plan</h3>
 <p>Use an authorised track from above. Check the titles and timings before importing your plan into Cut with the matching recording. The last clip ends when the recording ends.</p>
 <label>Recording for chapter suggestions<select data-k="cut-track"></select></label>
 <button type="button" data-k="cut-plan">Suggest chapters</button>
 <div data-k="cut-preview" aria-live="polite"></div>
 <p>For speech and screen recognition, use the workstation study guide. Import the resulting JSON through the track picker. Keep staff evidence private.</p></div>
 <div class="cut-source"><button type="button" data-k="cut-tool">Download editor source only</button>
 <span>For technical staff. This version installs packages online and omits the demo.</span></div>
 </details>
 <label>Find an exact phrase in selected tracks<input type="search" maxlength="120" data-k="query"></label>
 <button data-k="find">Find timestamps</button><div data-k="hits" aria-live="polite"></div>
 <details><summary>My institution library</summary><p>Optional server storage. Save only authorised extracts. Changes to the current selection do not delete stored copies.</p>
 <label>Search stored tracks<input data-k="term" maxlength="120"></label><button data-k="search">Find recordings</button><div data-k="results"></div></details>
 <h2>2. Map the syllabus</h2>
 <label>Course language<select data-k="language"><option>English</option><option>Deutsch</option><option>Urdu</option></select></label>
 <label>Course title<input data-k="title" maxlength="200"></label>
 <div class="bar"><label>Board or provider<input data-k="board" maxlength="140"></label><label>Level<input data-k="level" maxlength="120"></label><label>Version<input data-k="version" maxlength="100"></label><label>Minutes per class<input type="number" min="6" max="240" value="90" data-k="minutes"></label></div>
 <label>Official syllabus reference and date<input data-k="reference" maxlength="500"></label>
 <label>Outcome list (.txt)<input type="file" accept=".txt" data-k="syllabus"></label>
 <label>One authorised outcome summary per line<textarea data-k="goals" rows="5"></textarea></label>
 <button data-k="compare">Compare sources</button>
 <button data-k="generate">Draft remaining reviewed lessons on this device</button>
 <p data-k="status" role="status"></p><div data-k="map"></div>
 <label>Compare with an earlier staff report without replacing work<input type="file" accept=".json" data-k="diff"></label><div role="status" data-k="changes"></div>
 <label>Reopen a private evidence report for these same sources<input type="file" accept=".json" data-k="restore"></label>
 <div class="bar"><button data-k="export">Save staff evidence report</button><button data-k="create">Open draft in editor</button></div>
 <p>Each outcome creates one class with six editable slides. Review explanations, assessment keys and rights before using the existing save and review actions. No automatic publication.</p>
 <h2>AI practice studio</h2><p>English practice with fictional data. The interactive experiment also runs in the exported offline handout. Classroom slides and LMS text include the written instructions.</p>
 <select data-k="practice" aria-label="Experiment"></select><div data-k="experiment"></div><pre data-k="log"></pre>
 <button data-k="pilot">Open three-class English AI course</button></details>`;
  const get = (k) => root.querySelector('[data-k="' + k + '"]');
  get("language").value = org === "traindirekt" ? "Deutsch" : "English";
  const val = (k) => get(k).value.trim();
  const say = (t) => (get("status").textContent = t);
  function el(parent, tag, t) {
    const x = document.createElement(tag);
    x.textContent = t;
    parent.append(x);
    return x;
  }
  const btn = (parent, title, fn) => {
    const b = el(parent, "button", title);
    b.type = "button";
    b.onclick = safe(fn);
    return b;
  };
  function permission() {
    if (!val("rights") || !get("permit").checked)
      throw Error("Confirm permission and enter the reference.");
  }
  function invalidate() {
    rows = [];
    get("map").replaceChildren();
    say("Compare again after changing sources or outcomes.");
  }
  function add(batch) {
    permission();
    if (
      rows.length &&
      !confirm("Adding tracks will reset the comparison and notes. Continue?")
    )
      throw Error("Selection unchanged.");
    const all = [...sources, ...batch];
    if (
      all.length > 12 ||
      new Set(all.map((s) => s.label)).size !== all.length ||
      all.some((s) => s.label.length > 300) ||
      all.reduce((n, x) => n + x.cues.length, 0) > 100000
    )
      throw Error(
        "Use distinct labels, up to 12 recordings and 100,000 total cues.",
      );
    sources.push(...batch);
    list();
  }
  intake({
    root: get("factory"),
    safe,
    api,
    permission,
    add,
    sources,
    get,
    val,
  });
  get("find").onclick = () => {
    const q = val("query").toLowerCase(),
      hits = get("hits");
    hits.replaceChildren();
    if (!q) return;
    let count = 0;
    for (const [i, source] of sources.entries()) {
      for (const c of source.cues) {
        if (!c.text.toLowerCase().includes(q)) continue;
        if (++count <= 30)
          el(
            hits,
            "p",
            "V" +
              (i + 1) +
              " · " +
              time(c.at) +
              " · " +
              c.kind +
              " · " +
              c.text.slice(0, 500),
          );
      }
    }
    hits.prepend(
      document.createTextNode(count + " results. Showing up to 30."),
    );
  };
  const refreshCut = cutPanel({get,api,safe,download,permission,sources,org});
  refreshCut();
  function list() {
    refreshCut();
    get("hits").replaceChildren();
    invalidate();
    const box = get("sources");
    box.replaceChildren();
    sources.forEach((s, n) => {
      const p = el(
        box,
        "p",
        "V" +
          (n + 1) +
          " · " +
          s.label +
          " · " +
          s.cues.length +
          " cues · " +
          s.rights +
          " ",
      );
      btn(p, "Remove", () => {
        if (
          rows.length &&
          !confirm("Remove this track and reset the comparison and notes?")
        )
          return;
        sources.splice(n, 1);
        list();
      });
      btn(p, "Store privately", async () => {
        permission();
        await api("video-library", { action: "put", ...s });
        say("Saved in your private institution library.");
      });
    });
  }
  get("search").onclick = safe(async () => {
    const out = get("results");
    out.replaceChildren();
    const results = await api("video-library", {
      action: "list",
      term: val("term"),
    });
    el(out, "p", results.length + " tracks");
    for (const { label, digest, created, rights, note } of results) {
      const p = el(
        out,
        "p",
        label + " · " + created.slice(0, 10) + " · " + rights + " ",
      );
      const memo = el(
        el(p, "label", "Private teaching techniques, timestamps and pitfalls"),
        "textarea",
        "",
      );
      memo.maxLength = 2000;
      memo.value = note || "";
      btn(p, "Save teaching note", async () => {
        permission();
        await api("video-library", {
          action: "annotate",
          digest,
          note: memo.value,
        });
        say("Teaching note saved with the track.");
      });
      btn(p, "Add source", async () => {
        permission();
        add([await api("video-library", { action: "get", digest })]);
      });
      btn(p, "Delete stored copy", async () => {
        if (confirm("Remove this saved copy from your private library?")) {
          await api("video-library", { action: "remove", digest });
          p.remove();
        }
      });
    }
  });
  get("get").onclick = safe(async () => {
    permission();
    const url = canonical(val("url"));
    let result;
    try {
      result = await api("video-captions", {
        url,
        lang: val("lang"),
        authorised: true,
      });
    } catch {
      throw Error(
        "Captions unavailable or service disabled. Choose an authorised VTT or SRT instead.",
      );
    }
    add([{ label: url, cues: parseTrack(result.vtt), rights: val("rights") }]);
  });
  get("files").onchange = safe(async () => {
    const files = [...get("files").files];
    get("files").value = "";
    permission();
    if (
      files.length + sources.length > 12 ||
      files.some((x) => x.size > 4000000)
    )
      throw Error("Split this batch.");
    add(
      await Promise.all(
        files.map(async (x) => ({
          label: x.name,
          cues: parseTrack(await x.text()),
          rights: val("rights"),
        })),
      ),
    );
  });
  get("syllabus").onchange = safe(async () => {
    const f = get("syllabus").files[0];
    if (!f) return;
    if (f.size > 100000) throw Error("Use a shorter syllabus.");
    get("goals").value = await f.text();
    invalidate();
  });
  get("goals").oninput = invalidate;
  get("language").onchange = invalidate;
  function select(parent, empty) {
    const x = el(parent, "select", "");
    x.setAttribute("aria-label", "AI lab");
    if (empty) x.add(new Option("Use my own task", ""));
    for (const [key, [title]] of Object.entries(labs))
      x.add(new Option(title, key));
    return x;
  }
  const read = () =>
    rows.map((r) => ({
      goal: r.goal,
      decision: r.decision.value.trim(),
      refs: r.matches.filter(Boolean),
      lab: r.lab.value,
      lesson: r.lesson,
    }));
  function input(p, title) {
    const x = el(el(p, "label", title), "textarea", "");
    x.maxLength = 650;
    return x;
  }
  get("compare").onclick = safe(() => compare());
  function compare(saved) {
    permission();
    const results = align(
      val("goals")
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
      sources,
    );
    if (rows.length && !confirm("Replace this comparison and any notes in it?"))
      return;
    const box = get("map");
    box.replaceChildren();
    snapshot = val("goals");
    say(
      results.length +
        " outcomes · " +
        results.filter((r) => !r.matches.some(Boolean)).length +
        " without matches. Inspect each timestamp and write a decision even when sources agree.",
    );
    rows = results.map((r, n) => {
      const d = el(box, "details", "");
      el(
        d,
        "summary",
        n +
          1 +
          ". " +
          r.goal +
          " · " +
          (r.flags.join(", ") || "Multiple matches"),
      );
      r.matches.forEach((m, j) => {
        const p = el(
          d,
          "p",
          "V" +
            (j + 1) +
            " · " +
            (m
              ? time(m.at) +
                " · " +
                m.kind +
                " · " +
                m.hits +
                "/" +
                m.terms +
                " terms · " +
                m.text
              : "No candidate"),
        );
        if (m && technique(m.text).length)
          el(
            p,
            "strong",
            " · Possible technique · " + technique(m.text).join(", "),
          );
        if (
          m &&
          sources[j].label.startsWith("https://www.youtube.com/watch?v=") &&
          /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(
            sources[j].label,
          )
        ) {
          const a = el(p, "a", " Open at timestamp");
          a.href = sources[j].label + "&t=" + Math.floor(m.at);
          a.target = "_blank";
          a.rel = "noreferrer";
        }
      });
      r.decision = input(d, "Staff decision, evidence check and differences");
      r.lab = select(d, true);
      const preview = el(d, "p", "No lesson yet. Choose a method below.");
      function keep(lesson) {
        r.lesson = lesson;
        preview.textContent =
          lesson.title +
          " · " +
          lesson.explanation +
          " · " +
          lesson.workedExample;
      }
      r.lab.onchange = () => {
        r.lesson = null;
        preview.textContent = "Build again for the selected task.";
      };
      r.decision.oninput = () => {
        r.lesson = null;
        preview.textContent = "Build again after revising your decision.";
      };
      r.generate = async () => {
        permission();
        if (val("language") !== (org === "traindirekt" ? "Deutsch" : "English"))
          throw Error(
            "Use original writing for this language. The device model uses the institution default.",
          );
        if (!r.decision.value.trim()) throw Error("Record your review first.");
        keep(
          await runLocal(org, "lesson", {
            count: 6,
            goal: r.goal,
            decision: r.decision.value,
            lab: labs[r.lab.value]?.[4],
            evidence: r.matches.filter(Boolean).map((x) => x.text),
          }),
        );
      };
      btn(d, "Draft on this device", r.generate);
      const explanation = input(d, "Your original explanation"),
        worked = input(d, "Worked example"),
        question = input(d, "Quiz question"),
        key = input(d, "Private answer");
      for (const field of [explanation, worked, question, key])
        field.oninput = () => {
          r.lesson = null;
          preview.textContent = "Use your writing again to apply these edits.";
        };
      btn(d, "Use my writing", () => {
        const values = [explanation, worked, question, key].map((x) =>
          x.value.trim(),
        );
        if (values.some((x) => !x))
          throw Error("Complete the four original teaching fields.");
        const [e, w, q, a] = values,
          task =
            labs[r.lab.value]?.[4] ||
            "Change one assumption in the example and show how the outcome changes.";
        const activity =
          "In pairs, compare your approaches to “" +
          r.goal +
          "”. Identify one assumption and test it.";
        const rubric =
          "Give one mark each for a valid method, supporting evidence, a checked result and a limitation.";
        const lesson = {
          title: r.goal.slice(0, 80),
          explanation: e,
          workedExample: w,
          activity,
          lab: task,
          quiz: q,
          answer: a,
          misconception: "Ask which assumption could change the result.",
          markScheme: rubric,
          rubric,
          narration: e,
          homework:
            "Apply the method to a new case. Show your evidence and one limitation.",
          revision: "Explain the result without notes. " + q,
          reading: "Review the worked example and compare your evidence.",
        };
        const slideBodies = [r.goal, e, w, activity, task, q];
        if (slideBodies.some((x) => x.length > 400))
          throw Error(
            "Shorten the outcome or slide text to fit 400 characters.",
          );
        lesson.slides = slideBodies.map((body, i) => ({
          title: [
            "Goal",
            "Method",
            "Example",
            "Discuss",
            "Experiment",
            "Check",
          ][i],
          body,
          notes: i === 5 ? a : "Ask both groups to justify their approach.",
          support: "State what you know and what you still need to check.",
        }));
        keep(lesson);
      });
      r.hasWriting = () =>
        [explanation, worked, question, key].some((x) => x.value.trim());
      const previous = saved?.rows[n];
      if (previous) {
        r.decision.value = previous.decision;
        r.lab.value = previous.lab;
        if (previous.lesson) keep(previous.lesson);
      }
      return r;
    });
  }
  get("generate").onclick = safe(async () => {
    meta();
    const ready = rows.filter(
      (r) => !r.lesson && !r.hasWriting() && r.decision.value.trim(),
    );
    if (!ready.length)
      return say(
        "No pending reviewed lessons. Complete a decision or apply your own writing.",
      );
    for (const [i, r] of ready.entries()) {
      say("Drafting " + (i + 1) + " of " + ready.length + " · " + r.goal);
      try {
        await r.generate();
      } catch (e) {
        say(
          i + " drafted. Stopped at " + r.goal + ". Finished lessons retained.",
        );
        throw e;
      }
    }
    say(ready.length + " drafted. Check each lesson and answer before review.");
  });
  get("diff").onchange = safe(async () => {
    const f = get("diff").files[0];
    get("diff").value = "";
    const box = get("changes");
    box.replaceChildren();
    if (!f || f.size > 12000000)
      throw Error("Choose a private report up to 12 MB.");
    const changes = changeReview(org, JSON.parse(await f.text()), {
      org,
      meta: meta(),
      sources: await fingerprints(),
      rows: read(),
    });
    el(
      box,
      "strong",
      "Comparison snapshot · " +
        changes.length +
        " changes. Repeat after edits.",
    );
    for (const message of changes) el(box, "p", message);
  });
  get("restore").onchange = safe(async () => {
    permission();
    const f = get("restore").files[0];
    get("restore").value = "";
    if (!f || f.size > 12000000)
      throw Error("Choose a staff report up to 12 MB.");
    const saved = JSON.parse(await f.text());
    if (
      saved.org !== org ||
      !sources.length ||
      !Array.isArray(saved.rows) ||
      !saved.rows.length ||
      saved.rows.length > 120 ||
      JSON.stringify(await fingerprints()) !== JSON.stringify(saved.sources)
    )
      throw Error(
        "Choose the same institution and exact sources in the original order.",
      );
    for (const r of saved.rows) {
      if (
        typeof r.goal !== "string" ||
        typeof r.decision !== "string" ||
        r.decision.length > 650 ||
        !(r.lab === "" || Object.hasOwn(labs, r.lab))
      )
        throw Error("Check the saved outcome.");
      if (r.lesson) r.lesson = lesson(r.lesson, 6);
    }
    const goals = saved.rows.map((r) => r.goal);
    align(goals, sources);
    if (!confirm("Replace current working notes with this private review?"))
      return;
    for (const k of [
      "title",
      "level",
      "version",
      "board",
      "reference",
      "minutes",
      "language",
    ])
      get(k).value = saved.meta[k];
    get("goals").value = goals.join("\n");
    rows = [];
    compare(saved);
  });
  async function fingerprints() {
    return Promise.all(
      sources.map(async ({ label, rights, cues }) => {
        const bytes = new TextEncoder().encode(JSON.stringify(cues));
        const digest = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        return { label, rights, digest };
      }),
    );
  }
  function meta() {
    permission();
    if (!rows.length || snapshot !== val("goals"))
      throw Error("Compare the sources first.");
    return {
      ...Object.fromEntries(
        [
          "title",
          "level",
          "version",
          "board",
          "reference",
          "rights",
          "language",
        ].map((k) => [k, val(k)]),
      ),
      authorised: true,
      minutes: Number(val("minutes")),
    };
  }
  get("export").onclick = safe(async () =>
    download(
      new Blob(
        [
          JSON.stringify(
            { org, meta: meta(), sources: await fingerprints(), rows: read() },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      "private-video-review.json",
    ),
  );
  get("create").onclick = safe(() => apply(draft(org, meta(), read())));
  const experiment = get("practice");
  for (const [id, [name]] of Object.entries(labs))
    experiment.add(new Option(name, id));
  function demo() {
    get("log").textContent = "";
    practiceLab(
      get("experiment"),
      experiment.value,
      (t) => (get("log").textContent += t + "\n"),
    );
  }
  experiment.onchange = demo;
  demo();
  get("pilot").onclick = safe(() => {
    const c = draft(
      org,
      {
        title: "AI decisions and evidence",
        board: "Independent practice",
        reference: "Original synthetic experiments",
        level: "Introductory to applied",
        minutes: 90,
        version: "1",
        rights: "Original practice. Review before use.",
        authorised: true,
      },
      Object.entries(labs).map(([lab, x]) => ({
        goal: x[1],
        decision: "Independent synthetic exercise",
        refs: [],
        lab,
        lesson: workshopLesson(lab),
      })),
    );
    c.language = "English";
    apply(c);
  });
}
