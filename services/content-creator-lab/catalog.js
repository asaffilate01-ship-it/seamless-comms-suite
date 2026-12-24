import { pack } from "./curriculum/pilots.mjs";
import { readFileSync } from "node:fs";
import { schools, validate } from "./web/course.js";
export const catalog = Object.create(null);
for (const block of readFileSync(
  new URL("./syllabus.txt", import.meta.url),
  "utf8",
)
  .trim()
  .slice(1)
  .split("\n#")) {
  const [meta, ...rows] = block.split("\n");
  const [org, title, level, source] = meta.split("|"),
    de = org === "traindirekt";
  const lang = (en, ger) => (de ? ger : en);
  const c = {
    title,
    level,
    source,
    delivery: lang("Classroom", "Unterricht"),
    school: schools[org],
    code: org + "-01",
    board: lang("Independent teaching draft", "Interner Unterrichtsentwurf"),
    rights: lang(
      "Original exercises. Review before distribution.",
      "Eigene Übungen. Vor der Freigabe prüfen.",
    ),
    language: lang("English", "Deutsch"),
    support: lang("Recall", "Wiederholung"),
    version: "2026.12",
    weeks: rows.length,
    frequency: 1,
    minutes: 45,
    count: 6,
    outcomes: [],
    classes: [],
  };
  for (const row of rows) {
    const [
      topic,
      objective,
      explanation,
      workedExample,
      activity,
      quiz,
      answer,
      reason,
      homework,
      markScheme,
    ] = row.split("|");
    const ids = [c.outcomes.length];
    c.outcomes.push(objective);
    const lab =
      lang(
        "Compare your result with a partner. Change one detail in this example and explain how it affects the conclusion. ",
        "Vergleichen Sie Ihre Lösung zu zweit. Verändern Sie ein Detail im Beispiel und erklären Sie die Folge. ",
      ) + workedExample;
    const rubric = lang(
      "One point each for an accurate result, a justified method and a check against the original information.",
      "Je ein Punkt für ein richtiges Ergebnis, eine Begründung und eine Kontrolle anhand der Ausgangsdaten.",
    );
    const slides = [
      [
        topic,
        objective,
        lang(
          "What evidence would show you can do this?",
          "Woran erkennen Sie, dass Sie das Ziel erreicht haben?",
        ),
        lang(
          "Ask for a prediction before showing the example.",
          "Bitten Sie vor dem Beispiel um eine Vermutung.",
        ),
      ],
      [lang("Core idea", "Grundidee"), explanation, topic, reason],
      [
        lang("Worked example", "Beispiel"),
        workedExample,
        lang(
          "Identify the information that matters.",
          "Welche Angaben sind entscheidend?",
        ),
        lab,
      ],
      [
        lang("Your turn", "Ihre Aufgabe"),
        activity,
        lang(
          "Work in pairs and compare your methods.",
          "Vergleichen Sie Ihre Lösungswege zu zweit.",
        ),
        reason,
      ],
      [
        lang("Quick check", "Wissenscheck"),
        quiz,
        lang(
          "Write your answer before discussing it.",
          "Schreiben Sie Ihre Antwort vor der Diskussion auf.",
        ),
        answer + " · " + reason,
      ],
      [
        lang("Independent task", "Hausaufgabe"),
        homework,
        lang(
          "Hand in your reasoning and a check.",
          "Geben Sie Ihren Lösungsweg mit einer Kontrolle ab.",
        ),
        markScheme + " " + rubric,
      ],
    ].map(([title, body, support, notes]) => ({ title, body, support, notes }));
    c.classes.push({
      ids,
      focus: topic,
      content: {
        title: topic,
        explanation,
        workedExample,
        activity,
        lab,
        misconception: reason,
        quiz,
        answer,
        homework,
        markScheme,
        rubric,
        revision: explanation,
        narration: slides.map((s) => s.body).join(" "),
        reading:
          topic +
          " · " +
          lang(
            "Review the worked example on slide 3.",
            "Wiederholen Sie das Beispiel auf Folie 3.",
          ),
        slides,
      },
    });
  }
  catalog[org] = validate(c, true);
}
catalog.lessonahead = pack("debrief", "lessonahead");
catalog.ilmvero = pack("algebra", "ilmvero");
