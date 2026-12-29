import { canonical, parseTrack } from "./evidence.js";
export function queue(raw) {
  const lines = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 500)
    throw Error("Enter 1–500 individual video links.");
  return [...new Set(lines.map(canonical))];
}
export function technique(text) {
  return [
    ["Worked example", /\b(example|suppose|imagine|beispiel)\b/i],
    ["Demonstration", /\b(click|drag|select|type|press|klicken)\b/i],
    ["Check understanding", /\?|\b(quiz|predict|your turn)\b/i],
    ["Common error", /\b(mistake|avoid|error|fehler)\b/i],
  ]
    .filter(([, rx]) => rx.test(text))
    .map(([s]) => s);
}
export function intake({
  root,
  safe,
  api,
  permission,
  add,
  sources,
  get,
  val,
}) {
  root.innerHTML = `<details><summary>Course factory · bulk resources</summary>
 <p>Use a permitted collection to discover links. Review the queue before requesting captions. One page returns up to 50 links.</p>
 <label>Playlist or channel URL<input data-k="collection" type="url"></label>
 <label>Page<input data-k="page" type="number" min="1" max="50" value="1"></label>
 <button data-k="discover">Add page to queue</button>
 <label>Individual videos · one per line<textarea rows="6" data-k="queue" maxlength="100000"></textarea></label>
 <button data-k="batch">Fetch next batch</button>
 <p>Up to 12 selected tracks. Save tracks privately before clearing a selection. Failed links stay in the queue. Copy the queue before leaving this institution.</p>
 <p role="status" data-k="progress"></p></details>`;
  const progress = (t) => (get("progress").textContent = t);
  get("discover").onclick = safe(async () => {
    permission();
    const { links } = await api("video-discover", {
      url: val("collection"),
      page: Number(val("page")),
      authorised: true,
    });
    if (!links.length)
      return progress("No videos returned. Check the page and permissions.");
    const all = queue([val("queue"), ...links].join("\n"));
    get("queue").value = all.join("\n");
    progress(
      all.length +
        " distinct links queued. Check permissions before importing.",
    );
  });
  get("batch").onclick = safe(async () => {
    permission();
    if (sources.length >= 12)
      throw Error("Save your current selection and remove tracks first.");
    const remaining = new Set(
      queue(val("queue")).filter(
        (url) => !sources.some((s) => s.label === url),
      ),
    );
    let failed = 0,
      added = 0;
    for (const url of [...remaining].slice(0, 12 - sources.length)) {
      progress("Requesting " + url + " · " + added + " added");
      try {
        const result = await api("video-captions", {
          url,
          lang: val("lang"),
          authorised: true,
        });
        if (result.url !== url) throw Error();
        add([
          { label: url, rights: val("rights"), cues: parseTrack(result.vtt) },
        ]);
        remaining.delete(url);
        added++;
      } catch {
        failed++;
      }
    }
    get("queue").value = [...remaining].join("\n");
    progress(
      added +
        " added · " +
        failed +
        " unavailable or over capacity · " +
        remaining.size +
        " remaining. Move failed links to the end or import authorised files.",
    );
  });
}
export function changeReview(org, prior, current) {
  if (
    prior?.org !== org ||
    current.org !== org ||
    prior.meta?.title !== current.meta.title ||
    !Array.isArray(prior.rows) ||
    !Array.isArray(prior.sources) ||
    prior.rows.length > 120 ||
    prior.sources.length > 12
  )
    throw Error(
      "Choose a previous staff report for this course and institution.",
    );
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const previous = new Map(prior.rows.map((row) => [row.goal, row]));
  const goals = new Set(current.rows.map((row) => row.goal));
  const changes = [];
  if (!same(prior.meta, current.meta))
    changes.push(
      "Course details changed. Recheck the syllabus version and permissions.",
    );
  if (!same(prior.sources, current.sources))
    changes.push(
      "Sources, order or rights changed. Review the new evidence before reusing lessons.",
    );
  for (const row of current.rows) {
    const old = previous.get(row.goal);
    if (!old) changes.push("Added · " + row.goal);
    else if (!same(old.refs, row.refs))
      changes.push("Evidence changed · " + row.goal);
    else if (!same(old, row))
      changes.push("Teaching or review changed · " + row.goal);
  }
  for (const goal of previous.keys())
    if (!goals.has(goal)) changes.push("Removed · " + goal);
  if (!changes.length && !same([...previous.keys()], [...goals]))
    changes.push("Outcome order changed. Check the timetable.");
  return changes;
}
