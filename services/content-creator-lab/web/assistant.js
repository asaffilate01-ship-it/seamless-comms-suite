import { capability, runLocal, practice } from "./device.js";
export function assistant(root, { org, course, row, slide, index, commit }) {
  const box = document.createElement("details");
  box.innerHTML =
    '<summary>On-device drafting and practice feedback</summary><p class="model" role="status">Checking local model…</p><p>Uses the browser model only. First use may download model files. Use anonymous practice examples and review every suggestion. Nothing is submitted to a gradebook.</p><label>Topic or permitted syllabus extract<textarea maxlength="4000"></textarea></label><div class="bar"><button data-job="lesson">Draft class</button><button data-job="slide">Suggest slide</button></div><h3>Practice check</h3><p class="question"></p><label>Anonymous response<textarea maxlength="3000"></textarea></label><div class="bar"><button data-job="practice">Check short answer</button><button data-job="feedback">Suggest feedback</button><button data-job="cancel" hidden>Cancel</button></div><article hidden aria-live="polite"></article><button class="primary" hidden data-job="apply">Use reviewed suggestion</button>';
  root.prepend(box);
  const [topic, response] = box.querySelectorAll("textarea");
  const msg = box.querySelector("article"),
    apply = box.querySelector("[data-job=apply]"),
    cancel = box.querySelector("[data-job=cancel]"),
    jobs = box.querySelectorAll(
      "[data-job=lesson],[data-job=slide],[data-job=feedback]",
    );
  const l = row.content;
  topic.value = course.outcomes[index];
  box.querySelector(".question").textContent = l.quiz;
  let ready = false,
    controller,
    proposal;
  const set = (disabled) => jobs.forEach((b) => (b.disabled = disabled));
  set(true);
  capability(org).then((status) => {
    ready = ["available", "downloadable", "downloading"].includes(status);
    set(!ready);
    box.querySelector(".model").textContent = ready
      ? "Local model · " + status
      : "Model unavailable for this device or language. Manual editing and the exact-answer check remain available.";
  });
  function display(text) {
    msg.hidden = false;
    msg.textContent = text;
  }
  function reset() {
    controller?.abort();
    proposal = null;
    apply.hidden = true;
    msg.hidden = true;
  }
  box.oninput = reset;
  box.onclick = async (e) => {
    const task = e.target.dataset.job;
    if (!task) return;
    if (task === "cancel") {
      reset();
      return;
    }
    if (task === "apply") {
      if (!proposal) return;
      if (
        JSON.stringify(row) !== proposal.before ||
        course.title !== proposal.name ||
        course.outcomes[index] !== proposal.objective
      ) {
        reset();
        return display("The source changed. Generate a fresh suggestion.");
      }
      if (
        !confirm(
          "Replace the selected draft material? Save a copy first if needed.",
        )
      )
        return;
      if (proposal.task === "lesson") {
        row.content = proposal.data;
        course.outcomes[index] = topic.value.trim();
      } else l.slides[slide] = proposal.data;
      commit();
      return;
    }
    reset();
    try {
      if (task === "practice")
        return display(practice(l.answer, response.value, l));
      if (!ready || !topic.value.trim())
        throw Error("Enter a topic or syllabus extract first.");
      if (task === "feedback" && !response.value.trim())
        throw Error("Enter an anonymous response.");
      const context = {
        title: course.title,
        topic: topic.value.trim(),
        level: course.level,
        count: course.count,
      };
      if (task === "slide")
        Object.assign(context, { current: l.slides[slide], number: slide + 1 });
      if (task === "feedback")
        Object.assign(context, {
          question: l.quiz,
          answer: l.answer,
          rubric: l.rubric,
          response: response.value,
        });
      if (task === "lesson" && context.topic.length > 500)
        throw Error("Use up to 500 characters for a class learning outcome.");
      const snapshot = {
        before: JSON.stringify(row),
        name: course.title,
        objective: course.outcomes[index],
      };
      set(true);
      controller = new AbortController();
      cancel.hidden = false;
      display("Preparing a local suggestion…");
      const data = await runLocal(
        org,
        task,
        context,
        globalThis.LanguageModel,
        controller.signal,
      );
      if (!box.isConnected || controller.signal.aborted) return;
      const show = (obj) =>
        Object.entries(obj)
          .map(([key, value]) =>
            key === "slides"
              ? value
                  .map((s, n) => "Slide " + (n + 1) + "\n" + show(s))
                  .join("\n\n")
              : key + " — " + value,
          )
          .join("\n");
      display(show(data));
      if (task !== "feedback") {
        proposal = { ...snapshot, task, data };
        apply.hidden = false;
      }
    } catch (err) {
      if (err.name !== "AbortError") display(err.message);
    } finally {
      cancel.hidden = true;
      set(!ready);
    }
  };
}
