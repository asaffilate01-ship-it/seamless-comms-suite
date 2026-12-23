// These are simplified classroom experiments, independent of student records.
export const labs = {
  unipathway: [
    "Binary place values",
    "Decimal number",
    0,
    15,
    11,
    (n) =>
      n.toString(2).padStart(4, "0") +
      " = " +
      [8, 4, 2, 1]
        .filter((v) => n & v)
        .join(" + ")
        .replace(/^$/, "0"),
  ],
  skillfinch: [
    "Fictional five-minute contact time",
    "Elapsed minutes",
    0,
    8,
    1,
    (n) =>
      n < 5
        ? 5 - n + " minutes still required by this example label."
        : "Example time reached. Follow every other label instruction.",
  ],
  aldermere: [
    "Break-even at £600 fixed costs and £6 selling price",
    "Variable cost in pence",
    100,
    600,
    400,
    (n) =>
      n === 600
        ? "No contribution to fixed costs"
        : Math.ceil(60000 / (600 - n)) + " sales to cover fixed costs",
  ],
  traindirekt: [
    "Tabellenkalkulation",
    "Stückzahl zu je 15 Euro",
    1,
    20,
    4,
    (n) => n + " × 15 € = " + n * 15 + " €",
  ],
  quantminster: [
    "Simulated spread cost",
    "Units at bid 99 and offer 101",
    1,
    20,
    5,
    (n) => n * 2 + " points lost on an immediate round trip before fees",
  ],
  stemcoach: [
    "Straight line y = 3x − 2",
    "Input x",
    -10,
    10,
    4,
    (n) => "(" + n + ", " + (n * 3 - 2) + ")",
  ],
  aviation: [
    "Fictional task dependencies",
    "Task A duration in minutes",
    1,
    25,
    8,
    (n) =>
      "A and B start together. B lasts 12 min. Including 4 min review, total = " +
      (Math.max(n, 12) + 4) +
      " min",
  ],
  dispatchdeck: [
    "UTC exercise from 23:45",
    "Minutes after midnight",
    0,
    59,
    10,
    (n) =>
      "00:" +
      String(n).padStart(2, "0") +
      " UTC next day · " +
      (15 + n) +
      " minutes elapsed",
  ],
};
export function interactive(html, org) {
  const [title, label, min, max, value, calc] = labs[org];
  const de = org === "traindirekt";
  return html
    .replace(
      "</main>",
      `<details><summary>${title}</summary><label>${label}<input type="range" min="${min}" max="${max}" value="${value}" id="slider"></label><p id="output" aria-live="polite"></p></details>
 <details><summary>${de ? "Wiederholung" : "Find a revision explanation"}</summary><label>${de ? "Suchbegriff" : "Search this course"} <input id="term" type="search"></label><p id="found" aria-live="polite"></p></details></main>`,
    )
    .replace(
      "</script>",
      `
 const calc=${calc.toString()}
 const slider=q('#slider')
 slider.oninput=()=>q('#output').textContent=slider.value+' → '+calc(Number(slider.value))
 slider.oninput()
 q('#term').oninput=e=>{
 const word=e.target.value.trim().toLowerCase()
 const hits=c.classes.filter(x=>[x.title,x.explanation,x.workedExample].join(' ').toLowerCase().includes(word))
 q('#found').textContent=!word?'':hits.slice(0,3).map(x=>x.title+' — '+x.explanation).join('\\n\\n')||'${de ? "Kein Treffer" : "Try a different word"}'
 }
 </script>`,
    );
}
