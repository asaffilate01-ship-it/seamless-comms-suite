export function practice(api, safe, download) {
  const root = document.getElementById("practice");
  const action = document.getElementById("resumePractice");
  const extra = document.getElementById("extraTime");
  let timer;
  function reset() {
    clearInterval(timer);
    root.replaceChildren();
    extra.value = "0";
  }
  function node(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  async function run(data, focus) {
    const {
      attempt: a,
      available,
      events,
      analysis,
      programmes,
      selected,
      review,
    } = await api("practice", data);
    clearInterval(timer);
    root.replaceChildren();
    const button = (text, fn) => {
      const b = node("button", text);
      b.onclick = safe(fn);
      root.append(b);
    };
    if (!available) {
      root.append(node("p", "No scoped practice questions yet."));
      return;
    }
    if (!a || a.result) {
      const label = node("label", "Choose a teaching pack");
      const select = node("select", "");
      select.add(new Option("Across this institution", ""));
      for (const p of programmes) select.add(new Option(p.title, p.id));
      select.value = selected;
      label.append(select);
      root.append(label);
      button("Start new practice", () =>
        run({
          action: "start",
          plan: select.value,
          extra: Number(extra.value),
        }),
      );
    }
    if (!a) return;
    const { id, revision, result } = a;
    if (result) {
      root.append(
        node(
          "h3",
          (result.expired ? "Time ended · " : "Practice score · ") +
            result.raw +
            " / " +
            result.max,
        ),
      );
      for (const outcome of result.revise)
        root.append(node("p", "Revisit · " + outcome));
      if (result.revise.length)
        button("Practise missed outcomes", () =>
          run({ action: "start", revise: true, extra: Number(extra.value) }),
        );
      for (const row of review) {
        const detail = node("details", "");
        detail.append(
          node(
            "summary",
            (row.choice === row.answer ? "Correct" : "Revisit") +
              " · " +
              row.prompt,
          ),
          node("p", "Your response · " + (row.choice ?? "Skipped")),
          node("p", "Answer · " + row.answer),
          node("p", row.why),
        );
        root.append(detail);
      }
      const report = node("details", "");
      report.append(
        node("summary", "Question analysis across completed rehearsals"),
      );
      for (const row of analysis) {
        report.append(
          node("h4", row.prompt),
          node(
            "p",
            Math.round(row.proportionCorrect * 100) +
              "% correct across " +
              row.n +
              " attempts · Corrected correlation " +
              (row.correctedCorrelation?.toFixed(2) ?? "unavailable"),
          ),
        );
        for (const [label, count] of Object.entries(row.choices))
          report.append(node("p", label + " · " + count));
      }
      root.append(report);
      button("Download synthetic xAPI statements", () =>
        download(
          new Blob([JSON.stringify(events, null, 2)], {
            type: "application/json",
          }),
          "practice-xapi.json",
        ),
      );
      return;
    }
    const clock = node("p", "");
    root.append(clock);
    function tick() {
      const left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000));
      clock.textContent =
        Math.floor(left / 60) +
        ":" +
        String(left % 60).padStart(2, "0") +
        " remaining · " +
        a.answers.filter((v) => v !== null).length +
        " answers saved";
      if (!left) {
        clearInterval(timer);
        clock.textContent = "Check time and final score with Resume practice.";
      }
    }
    timer = setInterval(tick, 1000);
    tick();
    a.items.forEach((item, index) => {
      const field = node("fieldset", "");
      field.append(node("legend", index + 1 + ". " + item.prompt));
      item.options.forEach((text, choice) => {
        const label = node("label", text),
          radio = node("input", "");
        radio.type = "radio";
        radio.name = "practice" + index;
        radio.checked = a.answers[index] === choice;
        radio.onchange = safe(async () => {
          try {
            await run({ action: "answer", id, revision, index, choice }, index);
          } catch (error) {
            root.replaceChildren(
              node("p", "Answer not confirmed. Resume to check saved answers."),
            );
            clearInterval(timer);
            throw error;
          }
        });
        label.prepend(radio);
        field.append(label);
      });
      root.append(field);
    });
    if (focus !== undefined)
      setTimeout(
        () =>
          root
            .querySelector("input[name=practice" + focus + "]:checked")
            ?.focus({ preventScroll: true }),
        0,
      );
    button("Submit practice", () => {
      if (confirm("Finish this practice attempt?"))
        return run({ action: "submit", id, revision });
    });
  }
  action.onclick = safe(() => run({ action: "resume" }));
  return reset;
}
