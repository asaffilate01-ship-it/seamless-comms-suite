// Embedded in the learner handout. No network calls or learner identifiers.
export function track(modern) {
  const label = document.createElement("output");
  label.setAttribute("role", "status");
  document.querySelector("header").after(label);
  const say = (en, ger) => (label.textContent = de ? ger : en);
  function find(win) {
    for (let n = 0; win && n < 12; n++) {
      try {
        const api = win[modern ? "API_1484_11" : "API"];
        if (api) return api;
        if (win === win.parent) break;
        win = win.parent;
      } catch {
        break;
      }
    }
  }
  const api = find(window) || find(window.opener);
  const call = (method, ...args) =>
    api[modern ? method : "LMS" + method](...args);
  const ok = (v) => {
    if (String(v) !== "true") throw Error("LMS rejected request");
  };
  const base = modern ? "cmi." : "cmi.core.";
  const set = (k, v) => ok(call("SetValue", k, String(v)));
  const get = (k) => call("GetValue", k);
  const fail = () =>
    say(
      "Progress could not be saved. Keep this window open and contact your tutor.",
      "Fortschritt nicht gespeichert. Fenster offen lassen und Lehrkraft kontaktieren.",
    );
  let closed = false,
    complete = false;
  const visited = new Set();
  try {
    if (!api)
      return say(
        "Preview only · Launch from your LMS to save progress.",
        "Vorschau · Zum Speichern im LMS starten.",
      );
    ok(call("Initialize", ""));
    const status = get(base + (modern ? "completion_status" : "lesson_status"));
    complete = ["completed", "passed", "failed"].includes(status);
    const raw = get("cmi.suspend_data");
    if (raw) {
      const state = JSON.parse(raw);
      if (
        !Array.isArray(state.done) ||
        !state.done.every((n) => Number.isInteger(n) && data.classes[n])
      )
        throw Error();
      for (const n of state.done) visited.add(n);
      if (
        Number.isInteger(state.i) &&
        Number.isInteger(state.j) &&
        data.classes[state.i]?.slides[state.j]
      ) {
        i = state.i;
        j = state.j;
        $("classes").selectedIndex = i;
        show();
      }
    }
  } catch {
    return fail();
  }
  const button = document.createElement("button");
  button.className = "primary";
  $("save").after(button);
  function save() {
    if (closed) return;
    try {
      const done = complete || visited.size === data.classes.length;
      set(base + (modern ? "location" : "lesson_location"), i + "." + j);
      set("cmi.suspend_data", JSON.stringify({ i, j, done: [...visited] }));
      if (modern)
        set(
          "cmi.progress_measure",
          done ? 1 : visited.size / data.classes.length,
        );
      if (!complete)
        set(
          base + (modern ? "completion_status" : "lesson_status"),
          done ? "completed" : "incomplete",
        );
      set(base + "exit", done ? "" : "suspend");
      ok(call("Commit", ""));
      complete = done;
      say(
        done
          ? "Study complete · saved in LMS"
          : visited.size +
              " / " +
              data.classes.length +
              " sessions reviewed · saved",
        done
          ? "Im LMS abgeschlossen"
          : visited.size +
              " / " +
              data.classes.length +
              " Einheiten gespeichert",
      );
    } catch {
      fail();
    }
    button.disabled =
      complete || visited.has(i) || j !== data.classes[i].slides.length - 1;
    button.textContent =
      complete || visited.has(i)
        ? de
          ? "Bearbeitet"
          : "Reviewed"
        : j !== data.classes[i].slides.length - 1
          ? de
            ? "Bis zur letzten Folie lesen"
            : "Reach the last slide to confirm review"
          : de
            ? "Einheit bestätigen"
            : "Confirm session review";
  }
  button.onclick = () => {
    visited.add(i);
    save();
  };
  for (const id of ["next", "back", "classes"])
    $(id).addEventListener(id === "classes" ? "change" : "click", save);
  window.addEventListener("pagehide", (e) => {
    if (closed || e.persisted) return;
    save();
    closed = true;
    try {
      ok(call(modern ? "Terminate" : "Finish", ""));
    } catch {
      fail();
    }
  });
  save();
}
