import { useRef, useState } from "react";

const pins = {
  skillfinch: "de04549ab8e93a38e7d9f45e9b8f7d09fb0febdd80c72b5c5bbbadd9aefc4c3c",
  unipathway: "9b581fba4dc233e4af13777ca0129f08efce5ec60c4462519755cd89e939b4a3",
  traindirekt: "10201bbca5ad36f2dcb453edd8e04860d2898aa9ee8c5d9cbbab6f8a9d52a23c",
};
type School = keyof typeof pins;
type Row = {
  id: string;
  family: string;
  code: string;
  title: string;
  lessons?: number;
  language?: string;
  assets: { kind: string; name: string }[];
};
type Index = { institution: School; rows: Row[] };
type Mapping = { course: string; module: string; teacher: string; cohort: string };
const empty: Mapping = { course: "", module: "", teacher: "", cohort: "" };
export function DraftDesk({ school }: { school: School }) {
  const de = school === "traindirekt";
  const t = (en: string, german: string) => (de ? german : en);
  const sequence = useRef(0);
  const [index, setIndex] = useState<Index>();
  const [search, find] = useState("");
  const [group, filter] = useState("");
  const [status, say] = useState("");
  const [page, move] = useState(0);
  const [map, update] = useState<Record<string, Mapping>>({});
  const [centre, bind] = useState("");
  const list = (index?.rows || []).filter(
    (r) =>
      (!group || r.family === group) &&
      [r.code, r.title, r.family].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  function reset() {
    sequence.current++;
    setIndex(undefined);
    update({});
    bind("");
    find("");
    filter("");
    move(0);
    say("");
  }
  async function load(file: File) {
    reset();
    const current = sequence.current;
    try {
      if (file.size > 1000000) throw Error();
      const bytes = await file.arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      const org = Object.keys(pins).find((k) => pins[k as School] === hash);
      if (!org || org !== school) throw Error();
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (data.institution !== org) throw Error();
      if (sequence.current === current) setIndex(data);
    } catch {
      if (sequence.current === current)
        say(t("Check the institution and index edition.", "Einrichtung und Indexversion prüfen."));
    }
  }
  const ready = Object.entries(map).filter(([, m]) => Object.values(m).every((v) => v.trim()));
  function download() {
    if (!index || !ready.length || !centre.trim()) return;
    const plan = {
      status: "proposal",
      institution: index.institution,
      centre: centre.trim(),
      pin: pins[index.institution],
      proposals: ready.map(([id, m]) => ({ id, ...m })),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }),
    );
    a.download = index.institution + "-proposal.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const field = "min-h-11 min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
  return (
    <details className="m-3 min-w-0 rounded-xl border bg-card p-4 text-card-foreground">
      <summary className="cursor-pointer font-semibold">
        {t("Course distribution · Private drafts", "Kursverteilung · Private Entwürfe")}
      </summary>
      <p className="my-3 text-sm">
        {t(
          "Open the verified index.json locally. Use internal IDs only. Export proposals before leaving. Nothing is assigned or published.",
          "Geprüfte index.json lokal öffnen. Nur interne IDs verwenden. Entwürfe vor dem Verlassen exportieren. Keine Zuweisung oder Veröffentlichung.",
        )}
      </p>
      <input
        aria-label={t("Private index", "Privater Index")}
        className="max-w-full"
        type="file"
        accept=".json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      <p role="status">{status}</p>
      {index && (
        <>
          <div className="my-4 flex flex-wrap items-center gap-3">
            <strong>
              {index.institution} · {list.length} / {index.rows.length}
            </strong>
            <input
              className={field}
              type="search"
              placeholder={t("Find a course", "Kurs suchen")}
              value={search}
              onChange={(e) => {
                find(e.target.value);
                move(0);
              }}
            />
            <select
              aria-label={t("Family", "Bereich")}
              className={field}
              value={group}
              onChange={(e) => {
                filter(e.target.value);
                move(0);
              }}
            >
              <option value="">{t("All programmes", "Alle Programme")}</option>
              {[...new Set(index.rows.map((r) => r.family))].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <button type="button" className={field} onClick={reset}>
              {t("Clear", "Leeren")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className={field}
              placeholder={t("Centre ID", "Standort-ID")}
              value={centre}
              disabled={Object.keys(map).length > 0}
              onChange={(e) => bind(e.target.value)}
            />
            <button
              type="button"
              className={field}
              disabled={!centre.trim() || !ready.length}
              onClick={download}
            >
              {t("Export complete proposals", "Vollständige Vorschläge exportieren")} (
              {ready.length}/{Object.keys(map).length})
            </button>
          </div>
          {de && <p>Englische Entwürfe. Sprache und Förderfähigkeit separat prüfen.</p>}
          {list.slice(page, page + 10).map((r) => (
            <details key={r.id} className="border-b py-3">
              <summary className="cursor-pointer break-words">
                {r.family} · {r.title} <small>({r.assets.length})</small>
              </summary>
              <p className="my-2 text-sm">
                {r.language} {r.lessons || ""} ·{" "}
                {r.assets.some((a) => a.name === "draft.json")
                  ? t("Structured draft", "Strukturierter Entwurf")
                  : t("Resource review", "Materialprüfung")}
              </p>
              <ul className="max-h-44 overflow-auto break-all text-xs">
                {r.assets.map((a) => (
                  <li key={a.name}>
                    {a.kind} · {a.name}
                  </li>
                ))}
              </ul>
              {r.code !== "_shared" && (
                <div className="my-3 grid gap-2 sm:grid-cols-2">
                  {(Object.keys(empty) as (keyof Mapping)[]).map((key, i) => (
                    <label key={key}>
                      {t(key, ["Kurs", "Modul", "Lehrkraft", "Gruppe"][i])} ID
                      <input
                        disabled={!centre.trim()}
                        className={field + " w-full"}
                        maxLength={100}
                        value={map[r.id]?.[key] || ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          update((old) => ({
                            ...old,
                            [r.id]: { ...(old[r.id] || empty), [key]: v },
                          }));
                        }}
                      />
                    </label>
                  ))}
                </div>
              )}
            </details>
          ))}
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              className={field}
              disabled={!page}
              onClick={() => move(page - 10)}
            >
              {t("Previous", "Zurück")}
            </button>
            <button
              type="button"
              className={field}
              disabled={page + 10 >= list.length}
              onClick={() => move(page + 10)}
            >
              {t("Next", "Weiter")}
            </button>
          </div>
        </>
      )}
    </details>
  );
}
