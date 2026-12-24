// Render only learner fields. Each slide is also readable as a printed handout.
export function interact(s, de) {
  const body = document.getElementById("body"),
    hint = document.getElementById("hint");
  const node = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const lines = s.body.split("\n").filter((x) => x.trim());
  if (s.kind === "flashcard") {
    const reveal = node("details", "");
    reveal.append(
      node("summary", de ? "Aufdecken" : "Reveal explanation"),
      node("p", s.body),
    );
    body.replaceChildren(reveal);
  } else if (["checklist", "sequence", "timeline"].includes(s.kind)) {
    const list = node("ol", "");
    const result = node("output", "");
    const rows = lines.map((text, n) => ({ text, n }));
    if (s.kind === "sequence") rows.reverse();
    function render() {
      list.replaceChildren();
      rows.forEach(({ text }, index) => {
        const li = node("li", "");
        if (s.kind === "checklist") {
          const label = node("label", text),
            box = node("input", "");
          box.type = "checkbox";
          box.onchange = () =>
            (result.textContent =
              list.querySelectorAll(":checked").length + " / " + rows.length);
          label.prepend(box);
          li.append(label);
        } else {
          li.textContent = text;
          if (s.kind === "sequence") {
            for (const d of [-1, 1]) {
              const b = node("button", d < 0 ? "↑" : "↓");
              b.setAttribute(
                "aria-label",
                (d < 0
                  ? de
                    ? "Hoch"
                    : "Move up"
                  : de
                    ? "Runter"
                    : "Move down") +
                  " · " +
                  text,
              );
              b.disabled = !rows[index + d];
              b.onclick = () => {
                rows.splice(index + d, 0, ...rows.splice(index, 1));
                render();
                list.children[index + d].focus();
                result.textContent = rows.every((r, k) => r.n === k)
                  ? de
                    ? "Richtig"
                    : "Correct order"
                  : de
                    ? "Weiter üben"
                    : "Keep arranging";
              };
              li.tabIndex = -1;
              li.append(b);
            }
          }
        }
        list.append(li);
      });
    }
    render();
    body.replaceChildren(list, result);
  } else if (s.kind === "decision" || s.kind === "glossary") {
    const result = node("output", "");
    body.replaceChildren();
    for (const line of lines) {
      const [term, response] = line.split("|");
      const b = node("button", term);
      b.onclick = () => (result.textContent = response);
      body.append(b);
    }
    body.append(result);
  } else if (s.kind === "recall") {
    const input = node("input", ""),
      button = node("button", de ? "Prüfen" : "Check"),
      result = node("output", "");
    input.setAttribute("aria-label", s.title);
    const norm = (v) => v.toLowerCase().trim().replace(/\s+/g, " ");
    button.onclick = () =>
      (result.textContent =
        norm(input.value) === norm(s.support)
          ? de
            ? "Richtig"
            : "Correct"
          : de
            ? "Noch einmal versuchen"
            : "Try again");
    hint.textContent = "";
    body.append(node("br", ""), input, button, result);
  }
}
