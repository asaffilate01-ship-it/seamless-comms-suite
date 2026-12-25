export function studio({
  add,
  body,
  view,
  c,
  role,
  perform,
  base,
  request,
  refresh,
}) {
  const box = add(body, "section");
  add(box, "h2", "Course materials");
  add(
    box,
    "p",
    c.version +
      " · " +
      c.classes.length +
      " lessons · " +
      c.outcomes.length +
      " outcomes",
  );
  if (view.phase === "unstarted") return;
  if (view.phase !== "draft") {
    add(
      box,
      "p",
      "Download a learner package for private interoperability checks.",
    );
    for (const [format, label] of [
      ["series", "SCORM 2004 · whole course"],
      ["scorm2004", "SCORM 2004 · single SCO"],
      ["scorm12", "SCORM 1.2"],
    ]) {
      add(box, "button", label).onclick = () =>
        perform(async () => {
          const blob = await request(base + "/" + format, undefined, true);
          const href = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.download = format + ".zip";
          a.href = href;
          a.click();
          setTimeout(() => URL.revokeObjectURL(href), 30000);
        });
    }
    return;
  }
  if (role !== "author") return;
  const apply = (action, payload) =>
    perform(async () => {
      await request(base + "/decisions", {
        action,
        revision: view.revision,
        request: crypto.randomUUID(),
        payload,
      });
      await refresh();
    });
  const editor = add(box, "details");
  add(editor, "summary", "Edit lesson and teaching materials");
  const picker = add(add(editor, "label", "Choose lesson"), "select");
  c.classes.forEach(
    (x, i) =>
      (add(picker, "option", i + 1 + " · " + x.content.title).value = i),
  );
  const form = add(editor, "form");
  const field = (parent, label, value, max, short = false) => {
    const e = add(add(parent, "label", label), short ? "input" : "textarea");
    e.required = true;
    e.maxLength = max;
    e.value = value;
    return e;
  };
  function load() {
    form.replaceChildren();
    const index = Number(picker.value),
      l = c.classes[index],
      original = l.content;
    const map = add(form, "fieldset");
    add(map, "legend", "Learning outcomes");
    const checks = c.outcomes.map((name, i) => {
      const label = add(map, "label");
      const checkbox = add(label, "input");
      checkbox.type = "checkbox";
      checkbox.checked = l.ids.includes(i);
      add(label, "span", name);
      return checkbox;
    });
    const materials = {};
    for (const [k, value] of Object.entries(original)) {
      if (k === "slides") continue;
      const name = k.replace(/([A-Z])/g, " $1").toLowerCase();
      materials[k] = field(
        form,
        name[0].toUpperCase() + name.slice(1),
        value,
        k === "title" ? 300 : 3000,
        k === "title",
      );
    }
    const slides = original.slides.map((slide, i) => {
      const d = add(form, "details");
      add(d, "summary", "Slide " + (i + 1) + " · " + slide.title);
      const kind = add(add(d, "label", "Interaction"), "select");
      for (const name of [
        "text",
        "flashcard",
        "checklist",
        "sequence",
        "timeline",
        "decision",
        "glossary",
        "recall",
      ])
        add(kind, "option", name);
      kind.value = slide.kind || "text";
      add(
        d,
        "p",
        "For decisions and glossary entries use label | explanation per line. Sequences and decisions need at least two options.",
      );
      return {
        kind,
        title: field(d, "Slide title", slide.title, 80, true),
        body: field(d, "Slide text", slide.body, 400),
        support: field(d, "Learner support", slide.support, 400),
        notes: field(d, "Instructor notes", slide.notes, 1600),
      };
    });
    const reason = field(form, "Revision note", "", 1200);
    reason.minLength = 4;
    const values = (fields) =>
      Object.fromEntries(Object.entries(fields).map(([k, e]) => [k, e.value]));
    add(form, "button", "Save lesson revision");
    form.onsubmit = (e) => {
      e.preventDefault();
      const ids = checks.flatMap((x, i) => (x.checked ? [i] : []));
      apply("editLesson", {
        index,
        ids,
        reason: reason.value,
        content: { ...values(materials), slides: slides.map(values) },
      });
    };
  }
  picker.onchange = load;
  load();
  if (view.editions?.length > 1) {
    const versions = add(editor, "details");
    add(versions, "summary", "Version history");
    for (const source of view.editions.slice(0, -1)) {
      const label =
        source === 0 ? "Original library edition" : "Revision " + source;
      add(versions, "button", "Restore " + label).onclick = () => {
        if (confirm("Restore all lessons from " + label + " as a new draft?"))
          apply("restoreEdition", { source, reason: "Restored " + label });
      };
    }
  }
}
