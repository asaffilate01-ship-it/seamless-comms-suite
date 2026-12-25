// Role-filtered controls. The service independently verifies all actions.
export async function workspace({
  add,
  request,
  perform,
  refresh,
  body,
  role,
  view,
  base,
}) {
  const panel = (title) => {
    const e = add(body, "details");
    add(e, "summary", title);
    return e;
  };
  const info = await request(base + "/office");
  const money = (n) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: info.currency,
    }).format(n / 100);
  function action(parent, code, label, names, fixed = {}) {
    const detail = add(parent, "details");
    add(detail, "summary", label);
    const form = add(detail, "form");
    const titles = {
      slide: "Slide number",
      reference: "Invoice reference",
      minor: "Amount in minor units · " + info.currency,
      lesson: "Lesson number",
      minutes: "Verified CPD minutes",
      score: "Score out of 100",
      contract: "Contract reference",
      date: "Next follow-up date",
      evidence: "Verified evidence reference",
      reason: "Decision and reason",
      due: "Due date",
      asset: "Asset reference",
      receipt: "Receipt reference",
    };
    for (const k of [...names.split(" ").filter(Boolean), "reason"]) {
      const el = add(
        add(form, "label", titles[k]),
        k === "reason" ? "textarea" : "input",
      );
      el.name = "office_" + k;
      el.required = true;
      if (k === "reason") {
        el.minLength = 4;
        el.maxLength = 1200;
      } else if (["date", "due"].includes(k)) el.type = "date";
      else if (["minor", "score", "minutes", "lesson", "slide"].includes(k)) {
        el.type = "number";
        el.min = ["score", "minutes"].includes(k) ? 0 : 1;
        if (k === "score") el.max = 100;
      } else {
        el.maxLength = 80;
        el.pattern = "[a-zA-Z0-9_\\-]+";
      }
    }
    let key = crypto.randomUUID();
    form.oninput = () => {
      key = crypto.randomUUID();
    };
    add(form, "button", label);
    form.onsubmit = (e) => {
      e.preventDefault();
      const payload = {
        ...fixed,
        ...Object.fromEntries(
          [...new FormData(form)].map(([k, v]) => [k.slice(7), v]),
        ),
      };
      for (const k of ["minor", "score", "minutes", "lesson", "slide"])
        if (k in payload) payload[k] = Number(payload[k]);
      if (!confirm(label + "? This decision is recorded.")) return;
      perform(async () => {
        await request(base + "/office", {
          action: code,
          request: key,
          revision: info.revision,
          payload,
        });
        await refresh();
      });
    };
  }
  if(info.threads && view?.phase==="draft"){
    const box=panel("Editorial review · "+info.threads.filter(x=>!x.closed).length+" open");
    add(box,"p","Review a specific lesson and slide. The author replies against the current revision before independent resolution.");
    if(role==="reviewer")action(box,"commentSlide","Request a revision","lesson slide evidence",{edition:view.revision});
    for(const item of info.threads){
      add(box,"h3","Lesson "+item.lesson+" · Slide "+item.slide+" · Revision "+item.edition);
      add(box,"p",item.reason);
      for(const reply of item.replies)add(box,"p","Author · "+reply.edition+" · "+reply.reason);
      const fixed={item:item.id,edition:view.revision};
      if(item.closed)add(box,"p","Resolved · "+item.closed.reason);
      else if(role==="author")action(box,"replySlide","Reply to reviewer","evidence",fixed);
      else if(item.replies.at(-1)?.edition===view.revision)action(box,"resolveSlide","Resolve after review","evidence",fixed);
    }
  }
  if(info.available?.length||info.actions?.length){
    const open=info.actions.filter(x=>!x.closed);
    const box=panel("Evidence and follow-up · "+open.length+" open");
    add(box,"p","Use existing evidence references only. No personal or sensitive case details. These checks do not issue awards, process refunds or submit claims.");
    for(const item of info.available)action(box,"openAction",item.title,"date evidence",{kind:item.kind});
    for(const a of [...info.actions].sort((a,b)=>a.due.localeCompare(b.due))){
      add(box,"h3",a.title+" · "+(a.closed?"Checked":a.overdue?"Overdue":"Due")+" · "+a.due);
      add(box,"p",a.reason+" · "+a.evidence+" · "+a.owner);
      if(a.closed)add(box,"p",a.closed.reason+" · "+a.closed.evidence);
      else if(a.owner===role)action(box,"checkAction","Verify "+a.evidence,"evidence",{item:a.id});
    }
  }
  if(info.centre){
    const {totals:t,matrix,finance}=info.centre;
    const box=panel("Assigned programmes · "+t.runs+" registrations");
    add(box,"p",t.attended+" of "+t.planned+" scheduled attendances confirmed · "+t.completed+" internal completions · "+t.overdue+" overdue of "+t.open+" open actions");
    for(const f of finance){
      const amount=n=>new Intl.NumberFormat(undefined,{style:"currency",currency:f.currency}).format(n/100);
      add(box,"p",amount(f.billed)+" billed · "+amount(f.received)+" paid · "+amount(f.outstanding)+" outstanding");
    }
    if(matrix.length){
      add(box,"h3","Employer and practical evidence");
      for(const row of matrix)add(box,"p",row.run.slice(0,8)+" · "+row.title+" · "+row.due+" · "+row.state);
      add(box,"button","Export review matrix").onclick=()=>{
        const data=["Registration,Review,Due,Status",...matrix.map(r=>[r.run,r.title,r.due,r.state].join(","))];
        const a=document.createElement("a");
        a.download="assigned-evidence.csv";
        a.href=URL.createObjectURL(new Blob([data.join("\r\n")],{type:"text/csv"}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      };
    }
  }
  if (role === "registrar") {
    const p = panel("Admissions · " + info.admission);
    const stages = {
      new: ["enquiry", "Record enquiry"],
      enquiry: ["apply", "Log application"],
      application: ["offer", "Record offer"],
      offered: ["accept", "Confirm acceptance"],
    };
    if (stages[info.admission])
      action(p, ...stages[info.admission], "evidence");
    if (info.admission === "offered")
      action(p, "decline", "Record declined offer", "evidence");
  }
  if (info.classroom?.length) {
    const p = panel("Classroom and recordings");
    p.open = true;
    for (const item of info.classroom) {
      const destination = new URL(item.url);
      if (
        destination.protocol !== "https:" ||
        destination.username ||
        destination.password
      )
        continue;
      const link = add(
        add(p, "p"),
        "a",
        (item.kind === "live" ? "Join Teams session" : "Open recording") +
          " · Lesson " +
          item.lesson +
          " ↗",
      );
      link.href = destination.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }
  if (info.checks?.length) {
    const p = panel("Programme setup · " + info.checks.length + " outstanding");
    for (const issue of info.checks) add(p, "p", issue);
  }
  if (info.externalReady === false)
    add(
      body,
      "p",
      "Board closure requires verified independent evidence for this decision revision.",
    );
  if (
    info.incidents &&
    ["studying", "assessing", "decision", "closed"].includes(view.phase)
  ) {
    const p = panel(
      "Assessment observations · " +
        info.incidents.filter((x) => !x.resolution).length +
        " open",
    );
    add(
      p,
      "p",
      "Record evidence for human review. Observations never change scores.",
    );
    if (role !== "director" && view.phase !== "closed")
      action(p, "observe", "Record observation", "evidence");
    for (const item of info.incidents) {
      add(p, "p", item.reference + " · " + item.reason);
      if (item.resolution) add(p, "p", "Reviewed · " + item.resolution.reason);
      else if (role === "director")
        action(
          p,
          "resolveObservation",
          "Record review of " + item.reference,
          "evidence",
          { reference: item.reference },
        );
    }
  }
  if (info.tasks) {
    const p = panel(
      "Case file · " +
        info.tasks.filter((x) => !x.closed).length +
        " open tasks",
    );
    for (const x of info.caseHistory)
      add(p, "p", x.action + " · " + x.evidence);
    if (info.admission !== "new")
      action(p, "task", "Schedule follow-up", "date evidence");
    for (const x of info.tasks) {
      add(
        p,
        "p",
        (x.closed ? "Closed" : x.overdue ? "Overdue" : "Due") +
          " · " +
          x.date +
          " · " +
          x.reason,
      );
      if (!x.closed)
        action(p, "completeTask", "Close task " + x.id, "evidence", {
          task: x.id,
        });
    }
    add(p, "h3", "Verified correspondence");
    if (!info.correspondence.length)
      add(p, "p", "No verified message references available.");
    for (const x of info.correspondence)
      add(
        p,
        "p",
        x.date +
          " · " +
          x.direction +
          " · Thread " +
          x.thread +
          " · Receipt " +
          x.receipt,
      );
  }
  if (["director", "finance"].includes(role)) {
    const batch = await request(base + "/review-batch");
    const queue = panel("Finance review · " + batch.tasks.length + " tasks");
    add(queue, "p", "Across your assigned programmes. Refresh before acting. No payments, claims or messages are sent.");
    for (const task of batch.tasks) {
      const value = task.minor === null ? "" : new Intl.NumberFormat(undefined,
        { style: "currency", currency: task.currency }).format(task.minor / 100);
      add(queue, "p", [task.date, task.kind, task.reference, value,
        task.contact, "Programme " + task.run.slice(0, 8)].filter(Boolean).join(" · "));
    }
    if (!batch.tasks.length) add(queue, "p", "No pending finance tasks.");
    const p = panel("Teaching pay review");
    const { lines } = await request(base + "/payroll");
    const totals = new Map();
    for (const x of lines) {
      const label = x.currency + " · Tutor " + x.tutor;
      if (x.verified) totals.set(label, (totals.get(label) || 0) + x.minor);
      add(
        p,
        "p",
        label +
          " · " +
          x.run.slice(0, 8) +
          " · Lesson " +
          x.lesson +
          " · " +
          x.minutes +
          " min · " +
          (x.verified ? x.minor / 100 : "Recheck contract"),
      );
    }
    for (const [key, total] of totals) add(p, "h3", key + " · " + total / 100);
    add(
      p,
      "p",
      "Approved hours across assigned programmes. Unverified terms are excluded. No payroll transfer.",
    );
  }
  if (info.fees) {
    const p = panel(
      role === "learner"
        ? "My fees and support"
        : "Credit control · " +
            info.fees.filter((x) => x.balance).length +
            " outstanding",
    );
    p.open = info.fees.some(
      (f) => f.blocked || f.eligible || f.next.startsWith("Verify"),
    );
    add(
      p,
      "p",
      "Seven full days of grace apply to personal fees. A director must review restrictions. Existing lessons and support remain available.",
    );
    if (["finance", "director"].includes(role) && view.budget != null) {
      const billed = info.fees.reduce((n, f) => n + f.minor, 0);
      const paid = info.fees.reduce((n, f) => n + f.paid, 0);
      add(
        p,
        "p",
        "Invoiced " +
          money(billed) +
          " · Verified allocations " +
          money(paid) +
          " · Outstanding " +
          money(billed - paid),
      );
      if (view.budget !== billed)
        add(
          p,
          "p",
          "Budget awaiting allocation · " + money(view.budget - billed),
        );
      if (view.net !== paid)
        add(
          p,
          "p",
          "Check payment evidence against verified receipts. Difference · " +
            money(view.net - paid),
        );
    }
    if (role === "finance" && view.budget != null) {
      add(
        p,
        "p",
        "Evidence ledger only. No external messages or transactions.",
      );
      for (const payer of ["learner", "employer", "funder"]) {
        if (payer === "learner" && view.route !== "private") continue;
        action(
          p,
          "invoice",
          "Add " + payer + " instalment",
          "reference minor evidence " +
            (payer === "learner" ? "due" : "contract"),
          { payer },
        );
      }
    }
    for (const f of info.fees) {
      const line = add(p, "article");
      add(line, "h3", f.reference + " · " + money(f.balance));
      add(
        line,
        "p",
        [f.payer, f.due && "Due " + f.due, f.next].filter(Boolean).join(" · "),
      );
      if (f.contact)
        add(
          line,
          "p",
          "Funder " +
            f.funder +
            " · Contact " +
            f.contact +
            " · Claim by " +
            f.claimBy,
        );
      if (!f.balance || role === "learner") continue;
      const bind = (code, label, fields = "evidence") =>
        action(line, code, label, fields, { reference: f.reference });
      if (role === "finance") {
        if (f.reminder)
          bind("reminder", f.reminder + " · Record reminder evidence");
        bind("allocate", "Allocate verified receipt", "receipt minor");
        if (f.contact && !f.claim) bind("claim", "Record claim evidence");
        if (f.next === "Follow up with funder")
          bind("followUp", "Record follow-up", "evidence date");
      }
      if (role === "director" && f.eligible && !f.blocked)
        bind("restrict", "Restrict new lessons after review");
      if (f.blocked) bind("restore", "Restore access");
      if (!f.dispute) bind("dispute", "Flag dispute");
      if (!f.arrangement) bind("arrangement", "Protect payment arrangement");
      if (role === "director" && (f.dispute || f.arrangement))
        bind("resolve", "Resolve protection after review");
    }
  }
  if (info.assets || info.timesheets) {
    const p = panel("Class resources and teaching hours");
    if (["tutor", "registrar"].includes(role))
      action(p, "reserve", "Reserve equipment", "asset lesson");
    for (const x of info.assets || [])
      add(p, "p", x.asset + " · Lesson " + x.lesson);
    if (role === "tutor")
      action(p, "timesheet", "Record delivered teaching", "lesson evidence");
    for (const x of info.timesheets || []) {
      add(
        p,
        "p",
        "Lesson " +
          x.lesson +
          " · " +
          x.minutes +
          " min · " +
          money(x.minor) +
          " · " +
          (x.approved ? "Approved for review" : "Pending"),
      );
      if (role === "director" && !x.approved)
        action(
          p,
          "approveHours",
          "Approve hours for lesson " + x.lesson,
          "evidence",
          { lesson: x.lesson },
        );
    }
  }
  if (info.modules || info.graduation) {
    const p = panel("Module results and CPD");
    if (role === "assessor")
      action(p, "assess", "Record module mark", "lesson score evidence");
    for (const x of info.modules || []) {
      add(
        p,
        "p",
        "Lesson " +
          x.lesson +
          " · " +
          x.score +
          "% · " +
          (x.minutes == null ? "Awaiting IQA" : x.minutes + " CPD minutes"),
      );
      if (role === "moderator" && !x.confirmed)
        action(
          p,
          "verifyModule",
          "Verify lesson " + x.lesson,
          "minutes evidence",
          { lesson: x.lesson },
        );
    }
    if (info.graduation)
      add(
        p,
        "p",
        info.graduation.status +
          " · " +
          info.graduation.date +
          " · " +
          info.graduation.minutes +
          " minutes",
      );
    else if (role === "director" && view.phase === "closed")
      action(p, "graduate", "Record internal completion", "evidence");
  }
  if (["director", "moderator", "assessor"].includes(role)) {
    const timeline = await request(base + "/assessment", { action: "timeline" });
    if (timeline.state) {
      const history = panel("Practice activity · " + timeline.state);
      add(history, "p", "Leaving a tab can have many causes. These events do not establish misconduct or affect marks.");
      const labels = { start: "Started", focusLost: "Tab hidden", submit: "Submitted" };
      for (const event of timeline.events)
        add(history, "p", new Date(event.at).toLocaleString() + " · " + labels[event.action]);
    }
    const p = panel("Exam intelligence");
    const report = await request(base + "/assessment", { action: "report" });
    add(
      p,
      "p",
      report.n +
        " completed learners · " +
        (report.active || 0) +
        " in progress · " +
        (report.flags || 0) +
        " focus changes",
    );
    if (report.suppressed)
      add(
        p,
        "p",
        "Detailed statistics unlock at ten distinct completed learners on this assessment version.",
      );
    else {
      add(
        p,
        "h3",
        "Mean " +
          report.mean +
          "% · KR-20 " +
          (report.kr20?.toFixed(2) ?? "Unavailable"),
      );
      add(
        p,
        "p",
        "Score bands in 20-point intervals from 0 to 100% · " +
          report.distribution.join(" / "),
      );
      for (const x of report.topics) {
        add(p, "p", x.topic + " · " + x.correct + "%");
        const meter = add(p, "progress");
        meter.max = 100;
        meter.value = x.correct;
        meter.setAttribute("aria-label", x.topic);
      }
      for (const q of report.questions) {
        const item = add(p, "details");
        add(item, "summary", (q.review ? "Review · " : "") + q.prompt);
        add(
          item,
          "p",
          q.correct +
            "% correct · " +
            q.skipped +
            " skipped · Corrected correlation " +
            (q.correlation?.toFixed(2) ?? "Unavailable") +
            " · " +
            q.meanSeconds +
            "s mean answer interval",
        );
        for (const c of q.choices) add(item, "p", c.option + " · " + c.count);
      }
    }
  }
  if (["director", "reviewer", "moderator"].includes(role)) {
    const p = panel("Education Connect");
    const state = await request(base + "/exchange");
    add(p, "p", state.state);
    for (const x of state.summary || []) add(p, "p", x.kind + " · " + x.n);
    if (
      role === "director" &&
      state.state === "Awaiting release" &&
      !["unstarted", "draft"].includes(view.phase)
    )
      add(p, "button", "Queue reviewed edition").onclick = () => {
        if (confirm("Stage this edition for local review?"))
          perform(async () => {
            await request(base + "/exchange", {});
            await refresh();
          });
      };
  }
  if (role === "learner" && view.phase === "studying") {
    const p = panel("Practice assessment");
    const send = (payload) => request(base + "/assessment", payload);
    let s = await send({ action: "view" });
    function draw() {
      p.replaceChildren();
      add(p, "summary", "Practice assessment");
      const button = (title, payload) =>
        (add(p, "button", title).onclick = () =>
          perform(async () => {
            s = await send(payload);
            draw();
          }));
      if (!s) {
        add(
          p,
          "p",
          "The timer starts when you begin. Answers save as you select them.",
        );
        button("Begin timed practice", { action: "start" });
        return;
      }
      if (s.result) {
        add(p, "h3", "Result · " + s.result.raw + " / " + s.result.max);
        for (const topic of s.result.revise) add(p, "p", "Revise · " + topic);
        if (s.result.revise.length) {
          const box = add(p, "section");
          const drill = (payload) =>
            perform(async () => {
              const r = await send(payload);
              box.replaceChildren();
              if (r.feedback) add(box, "p", r.feedback);
              if (!r.item) {
                add(box, "h3", "Revision complete");
                return;
              }
              add(box, "h3", r.remaining + " remaining · " + r.item.outcome);
              add(box, "p", "Topics left to practise · " + r.topics);
              add(box, "p", r.item.prompt);
              r.item.options.forEach((option, choice) => {
                add(box, "button", option).onclick = () =>
                  drill({ action: "respond", choice, revision: r.revision });
              });
            });
          add(box, "button", "Practise missed topics").onclick = () =>
            drill({ action: "drill" });
        }
        return;
      }
      add(
        p,
        "p",
        "Ends " +
          new Date(s.deadline).toLocaleString() +
          ". Refresh to resume. Focus changes are recorded for review only.",
      );
      for (const [index, q] of s.items.entries()) {
        const f = add(p, "fieldset");
        add(f, "legend", q.prompt);
        q.options.forEach((option, choice) => {
          const el = add(f, "button", option);
          el.setAttribute("aria-pressed", String(s.answers[index] === choice));
          el.onclick = () =>
            perform(async () => {
              s = await send({
                action: "answer",
                revision: s.revision,
                index,
                choice,
              });
              if (s.result) draw();
              else
                Array.from(f.querySelectorAll("button")).forEach((b, i) =>
                  b.setAttribute("aria-pressed", String(choice === i)),
                );
            });
        });
      }
      add(p, "button", "Submit practice").onclick = () => {
        if (confirm("Submit your selected answers?"))
          perform(async () => {
            s = await send({ action: "submit", revision: s.revision });
            draw();
          });
      };
    }
    draw();
    document.onvisibilitychange = () => {
      if (p.isConnected && document.hidden && s && !s.result)
        void send({ action: "focusLost", revision: s.revision }).catch(
          () => {},
        );
    };
  }
}
