import { createPortal } from "react-dom";
import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
type Person = { id: string; name: string };
type Task = {
  id: string;
  title: string;
  due: string;
  owner: string;
  done: boolean;
};
type Mail = {
  id: string;
  file: string | null;
  sender: string;
  addresses: string;
  subject: string;
  direction: string;
  at: string;
  attachments: number;
  body?: string;
};
type RecordRow = {
  id: string;
  ref: string;
  title: string;
  kind: string;
  status: string;
  priority: string;
  owner: string;
  due: string;
  open: number;
};
type Detail = RecordRow & {
  revision: number;
  tasks: Task[];
  messages: Mail[];
  notes: { id: string; by: string; at: number; text: string }[];
  documents: { id: string; name: string; digest: string }[];
  outbox: {
    id: string;
    to: string;
    author: string;
    subject: string;
    body: string;
    state: string;
    document: string | null;
  }[];
  history: {
    seq: number;
    actor: string;
    at: number;
    action: string;
    item: string;
  }[];
};
type List = {
  centre: string;
  mailbox: string;
  role: string;
  people: Person[];
  sendEnabled: boolean;
  more: boolean;
  records: RecordRow[];
  mail: Mail[];
  tasks: { file: string; title: string; task: Task }[];
};
const label: Record<string, string> = {
  skillfinch: "SkillFinch",
  traindirekt: "TrainDirekt",
  quantminster: "Quantminster Academy",
  aldermere: "Aldermere",
  dispatchdeck: "DispatchDeck",
  aviation: "Aviation Academy",
  lessonahead: "LessonAhead",
  omniqora: "Omniqora",
  stemcoach: "StemCoach",
  ilmvero: "Ilmvero",
};
type Account = {
  id: string;
  app_metadata?: {
    [key: string]: unknown;
    education_cases?: Record<string, { role: string; centre: string }>;
  };
};
export default function EducationCases({
  brand,
  centre,
}: {
  brand: string;
  centre?: string;
}) {
  const [grant, set] = useState("");
  useEffect(() => {
    let alive = true,
      version = 0;
    const update = (user?: Account) => {
      if (!alive) return;
      const a = user?.app_metadata?.education_cases?.[brand];
      set(
        a && user && (!centre || centre === a.centre)
          ? JSON.stringify([user.id, a.centre, a.role])
          : "",
      );
    };
    try {
      if (!supabase?.auth?.onAuthStateChange) return;
    } catch {
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      version++;
      update(s?.user);
    });
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!version) update(data.session?.user);
      })
      .catch(() => {
        if (!version) update();
      });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [brand, centre]);
  return grant ? (
    <Launch key={grant + brand} brand={brand} uid={JSON.parse(grant)[0]} />
  ) : null;
}
function Launch({ brand, uid }: { brand: string; uid: string }) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="m-2 min-h-11 rounded-lg border border-border bg-card px-4 font-semibold text-card-foreground"
        onClick={() => set(true)}
      >
        {label[brand]} · {brand === "traindirekt" ? "Fallakten" : "Case files"}
      </button>
      {open &&
        createPortal(
          <Workspace brand={brand} uid={uid} close={() => set(false)} />,
          document.body,
        )}
    </>
  );
}
function Workspace({
  brand,
  uid,
  close,
}: {
  brand: string;
  uid: string;
  close: () => void;
}) {
  const de = brand === "traindirekt",
    t = (en: string, ger: string) => (de ? ger : en);
  const [list, setList] = useState<List>(),
    [file, setFile] = useState<Detail>(),
    [mail, setMail] = useState<Mail>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [offset, setOffset] = useState(0),
    [tab, setTab] = useState(0);
  const ref = useRef<HTMLDialogElement>(null),
    lock = useRef(false),
    alive = useRef(true),
    retry = useRef({ key: "", id: "" });
  const read = async <T,>(payload: Record<string, unknown>) => {
    const current = await supabase.auth.getSession();
    if (current.data.session?.user.id !== uid || !alive.current) throw Error();
    const { data, error } = await supabase.functions.invoke("education-cases", {
      body: { brand, payload },
    });
    if (error?.context?.status === 403) {
      setList(undefined);
      setFile(undefined);
      setMail(undefined);
    }
    if (error || !data || !alive.current) throw Error();
    return data as T;
  };
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch {
      setError(
        t(
          "Action not confirmed. Check MFA, permissions and outstanding items. Refresh before retrying.",
          "Aktion nicht bestätigt. MFA, Rechte und offene Aufgaben prüfen. Vor erneutem Versuch aktualisieren.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const refresh = async (id?: string, page = offset) => {
    const next = await read<List>({
      action: "list",
      query: search,
      offset: page,
    });
    setList(next);
    setOffset(page);
    setFile(
      id ? await read<Detail>({ action: "detail", file: id }) : undefined,
    );
  };
  useEffect(() => {
    alive.current = true;
    const modal = ref.current;
    modal?.showModal();
    void run(() => refresh());
    const timer = setTimeout(() => modal?.close(), 15 * 60000);
    return () => {
      alive.current = false;
      clearTimeout(timer);
    };
    // First read is scoped to this keyed session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const open = (id: string) =>
    run(async () => {
      setMail(undefined);
      await refresh(id);
      setTab(3);
      ref.current?.scrollTo(0, 0);
    });
  const show = (id: string) =>
    run(async () => {
      setMail(await read<Mail>({ action: "message", item: id }));
      ref.current?.scrollTo(0, 0);
    });
  const change = async (action: string, values: Record<string, string>) => {
    const body = {
      action,
      ...values,
      ...(action === "create"
        ? {}
        : { file: file?.id, revision: file?.revision }),
    };
    const key = JSON.stringify(body);
    if (retry.current.key !== key)
      retry.current = { key, id: crypto.randomUUID() };
    const result = await read<{ file: string }>({
      ...body,
      request: retry.current.id,
    });
    await refresh(result.file);
    retry.current = { key: "", id: "" };
    setMail(undefined);
    setTab(3);
  };
  const edit = (action: string, item: string) =>
    run(() => change(action, { item }));
  function submit(action: string) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      void run(async () => {
        const fields: Record<string, string> = {};
        for (const [k, v] of Array.from(new FormData(form).entries())) {
          if (typeof v === "string") fields[k] = v;
          else {
            if (v.size > 524288) throw Error();
            const bytes = new Uint8Array(await v.arrayBuffer());
            let raw = "";
            for (const ch of bytes) raw += String.fromCharCode(ch);
            fields.content = btoa(raw);
          }
        }
        await change(action, fields);
        form.reset();
      });
    };
  }
  const readOnly = list?.role === "audit",
    canEdit = !readOnly && file?.status !== "closed",
    manager = list?.role === "manager";
  const person = (id: string) =>
    list?.people.find((x) => x.id === id)?.name || id;
  const owner = (id = uid) => (
    <label>
      {t("Assigned to", "Zuständig")}
      <select name="owner" defaultValue={id} required>
        {list?.people.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
  const due = (value?: string) => (
    <label>
      {t("Due date", "Fällig am")}
      <input name="due" type="date" required defaultValue={value} />
    </label>
  );
  const date = (at: number | string) =>
    new Date(at).toLocaleString(de ? "de-DE" : "en-GB");
  const field = (name: string, text: string, type = "text", value = "") => (
    <label>
      {text}
      <input required type={type} name={name} defaultValue={value} />
    </label>
  );
  const section = (title: string, children: ReactNode) => (
    <details>
      <summary>{title}</summary>
      {children}
    </details>
  );
  const button = (title: string, fn: () => void) => (
    <button type="button" onClick={fn}>
      {title}
    </button>
  );
  const mails = (items: Mail[]) =>
    items.map((m) => (
      <button
        type="button"
        className="caseRow"
        key={m.id}
        onClick={() => show(m.id)}
      >
        <small>
          {m.direction} · {date(m.at)}
        </small>
        <strong>{m.subject || "—"}</strong>
        {m.direction === "inbound" ? m.sender : m.addresses}
      </button>
    ));
  const download = (id: string) =>
    run(async () => {
      const { content } = await read<{ content: string }>({
        action: "document",
        item: id,
        file: file?.id,
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], {
          type: "application/octet-stream",
        }),
      );
      a.download = "case-" + id + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    });
  const labels = [
    t("Files", "Akten"),
    t("Unfiled mail", "Posteingang"),
    t("Due tasks", "Aufgaben"),
    t("Current file", "Aktuelle Akte"),
  ];
  return (
    <dialog
      ref={ref}
      aria-label={label[brand] + " " + labels[0]}
      onClose={close}
      className="eduCases bg-background text-foreground"
    >
      <style>{`
dialog.eduCases{box-shadow:0 18px 50px #061b3155;margin:auto;padding:0;border:0;border-radius:18px;width:min(960px,96vw);height:92dvh;max-width:96vw;max-height:96dvh;background-color:Canvas;color:CanvasText;font:16px/1.5 system-ui;overflow:auto;overflow-wrap:anywhere}
.eduCases::backdrop{background:#081831aa}.eduCases *{box-sizing:border-box;min-width:0}.eduCases .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.eduCases .top{padding:14px 18px;background:#102f39;color:#fff;justify-content:space-between}.eduCases fieldset{padding:clamp(12px,3vw,28px);border:0}.eduCases label,.eduCases strong,.eduCases small{display:block}.eduCases label{font-size:.9rem;font-weight:600}.eduCases small{color:inherit;opacity:.85}.eduCases button,.eduCases summary{cursor:pointer;min-height:44px;padding:10px 14px;border-radius:10px;font-weight:600}.eduCases .top button{background:#204b55;color:#fff;border-color:#8aabb2}.eduCases button{border:1px solid #85989c;white-space:normal;max-width:100%;color:inherit}.eduCases button:hover,.eduCases button[aria-pressed=true],.eduCases button:not([type]){background:#096255;color:white}.eduCases button:disabled{opacity:.5}.eduCases input,.eduCases textarea,.eduCases select{display:block;width:100%;border:1px solid #84969a;border-radius:9px;padding:10px;background:Canvas;color:CanvasText;min-height:44px;font:16px/1.45 system-ui}.eduCases textarea{min-height:110px}.eduCases form{display:grid;gap:12px;padding:12px}.eduCases .caseRow,.eduCases article,.eduCases details{width:100%;display:block;text-align:left;border:1px solid #94a3b866;border-radius:12px;padding:12px;margin:10px 0}.eduCases h2{font-size:1.35rem;font-weight:700}.eduCases p{white-space:pre-wrap;margin:8px 0}.eduCases :focus-visible{outline:3px solid #ca8517;outline-offset:2px}.eduCases [role=alert]{background:#fff1cf;color:#654714;padding:12px}.eduCases .alert{color:#9c4213;background:#ffedcf;padding:4px 8px;border-radius:6px}.eduCases .search{grid-template-columns:minmax(0,1fr) auto;padding:14px 0}
@media(min-width:640px){.eduCases .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}}
 `}</style>
      <div className="bar top">
        <div>
          <strong>
            {label[brand]} · {t("Case files", "Fallakten")}
          </strong>
          <small>
            {list?.centre} {list?.mailbox} · {list?.role}
          </small>
        </div>
        {button(t("Close", "Schließen"), close)}
      </div>
      {error && <div role="alert">{error}</div>}
      <fieldset disabled={busy}>
        <div className="bar">
          {labels.map((v, i) => (
            <button
              type="button"
              key={v}
              disabled={i === 3 && !file}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                setMail(undefined);
              }}
            >
              {v}
            </button>
          ))}
          {button(t("Refresh", "Aktualisieren"), () =>
            run(async () => {
              setMail(undefined);
              await refresh(file?.id);
            }),
          )}
        </div>
        <small role="status">
          {busy
            ? t("Loading…", "Lädt…")
            : list && !list.sendEnabled
              ? t(
                  "Outbound email disabled · drafts only",
                  "Versand deaktiviert · nur Entwürfe",
                )
              : ""}
        </small>
        {list && (
          <>
            {mail && (
              <article>
                <h2>{mail.subject}</h2>
                <p>
                  {mail.sender} → {mail.addresses}
                </p>
                <small>
                  {date(mail.at)} · {mail.attachments}{" "}
                  {t(
                    "attachments in original mailbox",
                    "Anhänge im Originalpostfach",
                  )}
                </small>
                <p>{mail.body}</p>
                <div className="bar">
                  {button(t("Dismiss", "Ausblenden"), () => setMail(undefined))}
                  {file &&
                    canEdit &&
                    (!mail.file
                      ? button(
                          t("File under ", "Zuordnen zu ") + file.ref,
                          () => edit("link", mail.id),
                        )
                      : mail.file === file.id &&
                        button(
                          t("Unlink from file", "Zuordnung entfernen"),
                          () => edit("unlink", mail.id),
                        ))}
                  {!file && !mail.file && (
                    <p>
                      {t(
                        "Open a file first, then choose this email.",
                        "Zuerst eine Akte öffnen, dann diese E-Mail wählen.",
                      )}
                    </p>
                  )}
                </div>
              </article>
            )}
            {tab < 2 && (
              <form
                className="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  setMail(undefined);
                  void run(() => refresh(file?.id, 0));
                }}
              >
                <input
                  placeholder={t(
                    "Name, reference or subject",
                    "Name, Referenz oder Betreff",
                  )}
                  aria-label={t("Search", "Suche")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button>{t("Search", "Suchen")}</button>
              </form>
            )}
            {tab === 0 && (
              <>
                {!readOnly &&
                  section(
                    t("Create case file", "Akte anlegen"),
                    <form onSubmit={submit("create")}>
                      <label>
                        {t("Record type", "Kategorie")}
                        <select name="kind">
                          {"student application candidate course module tutor staff employer apprentice complaint assessment funding support"
                            .split(" ")
                            .map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                        </select>
                      </label>
                      {field(
                        "ref",
                        t(
                          "Record reference · check against source",
                          "Referenz mit Quelle abgleichen",
                        ),
                      )}
                      {field("title", t("File title", "Titel"))}
                      {due()}
                      <button>{t("Create file", "Anlegen")}</button>
                    </form>,
                  )}
                {list.records.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className="caseRow"
                    onClick={() => open(c.id)}
                  >
                    <small>
                      {c.kind} · {c.ref} · {c.status}
                    </small>
                    <strong>{c.title}</strong>
                    {person(c.owner)} · {c.due} · {c.open}{" "}
                    {t("open tasks", "offene Aufgaben")} ·{" "}
                    <span className={c.priority !== "normal" ? "alert" : ""}>
                      {c.priority}
                    </span>
                  </button>
                ))}
                {!list.records.length && (
                  <p>{t("No matching files.", "Keine passenden Akten.")}</p>
                )}
              </>
            )}
            {tab === 1 && (
              <>
                <p>
                  {file
                    ? file.ref + " · " + file.title
                    : t(
                        "Select a case before filing.",
                        "Vor Zuordnung Akte wählen.",
                      )}
                </p>
                {mails(list.mail)}
                {!list.mail.length && (
                  <p>
                    {t(
                      "No matching unfiled mail.",
                      "Keine passenden Nachrichten.",
                    )}
                  </p>
                )}
              </>
            )}
            {tab === 2 && (
              <>
                {list.tasks.map(({ task, file: id, title }) => (
                  <button
                    className="caseRow"
                    type="button"
                    key={task.id}
                    onClick={() => open(id)}
                  >
                    <small>{title}</small>
                    <strong>{task.title}</strong>
                    {task.due} · {person(task.owner)}
                  </button>
                ))}
                {!list.tasks.length && (
                  <p>{t("No open tasks.", "Keine offenen Aufgaben.")}</p>
                )}
              </>
            )}
            {tab < 3 && (
              <div className="bar">
                {offset > 0 &&
                  button(t("Previous", "Zurück"), () =>
                    run(() => refresh(file?.id, offset - 100)),
                  )}
                {list.more &&
                  button(t("Next", "Weiter"), () =>
                    run(() => refresh(file?.id, offset + 100)),
                  )}
              </div>
            )}
            {file && tab === 3 && (
              <div key={file.id + "-" + file.revision}>
                <article>
                  <small>
                    {file.ref} · {file.status} · {file.priority}
                  </small>
                  <h2>{file.title}</h2>
                  <p>
                    {person(file.owner)} · {file.due}
                  </p>
                  {canEdit &&
                    section(
                      t("Manage file", "Akte bearbeiten"),
                      <form onSubmit={submit("manage")}>
                        {owner(file.owner)}
                        {due(file.due)}
                        <label>
                          Status
                          <select name="status" defaultValue={file.status}>
                            <option>open</option>
                            <option>waiting</option>
                            <option>escalated</option>
                          </select>
                        </label>
                        <label>
                          {t("Priority", "Priorität")}
                          <select name="priority" defaultValue={file.priority}>
                            <option>normal</option>
                            <option>high</option>
                            <option>urgent</option>
                          </select>
                        </label>
                        <button>{t("Save changes", "Speichern")}</button>
                      </form>,
                    )}
                </article>
                <div className="cols">
                  <div>
                    {section(
                      t("Tasks", "Aufgaben") + " · " + file.tasks.length,
                      <>
                        {file.tasks.map((x) => (
                          <article key={x.id}>
                            {x.title} · {x.due} · {person(x.owner)}{" "}
                            {x.done
                              ? "✓"
                              : canEdit &&
                                (manager || x.owner === uid) &&
                                button(t("Complete", "Erledigen"), () =>
                                  edit("complete", x.id),
                                )}
                          </article>
                        ))}
                        {canEdit && (
                          <form onSubmit={submit("task")}>
                            {field("title", t("New task", "Neue Aufgabe"))}
                            {owner()}
                            {due()}
                            <button>
                              {t("Add task", "Aufgabe hinzufügen")}
                            </button>
                          </form>
                        )}
                      </>,
                    )}
                    {section(
                      t("Notes", "Notizen") + " · " + file.notes.length,
                      <>
                        {file.notes.map((n) => (
                          <article key={n.id}>
                            <small>
                              {person(n.by)} · {date(n.at)}
                            </small>
                            <p>{n.text}</p>
                          </article>
                        ))}
                        {canEdit && (
                          <form onSubmit={submit("note")}>
                            <label>
                              {t("Internal note", "Interne Notiz")}
                              <textarea required name="text" />
                            </label>
                            <button>{t("Add note", "Hinzufügen")}</button>
                          </form>
                        )}
                      </>,
                    )}
                    {section(
                      t("Documents", "Dokumente") +
                        " · " +
                        file.documents.length,
                      <>
                        {file.documents.map((d) => (
                          <article key={d.id}>
                            {button(d.name, () => download(d.id))}
                            <small>SHA-256 · {d.digest}</small>
                          </article>
                        ))}
                        {canEdit && (
                          <form onSubmit={submit("upload")}>
                            {field(
                              "name",
                              t("Document title", "Dokumenttitel"),
                            )}
                            <label>
                              PDF · 512 KiB
                              <input
                                required
                                type="file"
                                name="content"
                                accept=".pdf"
                              />
                            </label>
                            <button>
                              {t("Add reviewed PDF", "Geprüfte PDF hinzufügen")}
                            </button>
                          </form>
                        )}
                      </>,
                    )}
                  </div>
                  <div>
                    {section(
                      t("Filed mail", "Zugeordnete E-Mails") +
                        " · " +
                        file.messages.length,
                      <>
                        {mails(file.messages)}
                        {button(
                          t("Browse unfiled mail", "Posteingang öffnen"),
                          () => {
                            setSearch("");
                            setTab(1);
                            void run(async () => {
                              setList(await read<List>({ action: "list" }));
                              setOffset(0);
                            });
                          },
                        )}
                      </>,
                    )}
                    {canEdit &&
                      section(
                        t("Compose email", "E-Mail verfassen"),
                        <form onSubmit={submit("draft")}>
                          {field("to", t("Recipient", "Empfänger"), "email")}
                          {field("subject", t("Subject", "Betreff"))}
                          <label>
                            {t("Message", "Nachricht")}
                            <textarea required name="body" />
                          </label>
                          <label>
                            {t("Document", "Dokument")}
                            <select name="document">
                              <option value="">—</option>
                              {file.documents.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button>
                            {t("Save draft", "Entwurf speichern")}
                          </button>
                        </form>,
                      )}
                    {section(
                      t("Outbox", "Postausgang") + " · " + file.outbox.length,
                      file.outbox.map((d) => (
                        <article key={d.id}>
                          <strong>{d.subject}</strong>
                          <small>
                            {d.to} · {d.state} · {person(d.author)}
                          </small>
                          <p>{d.body}</p>
                          {d.document && (
                            <p>
                              {
                                file.documents.find((x) => x.id === d.document)
                                  ?.name
                              }
                            </p>
                          )}
                          {canEdit &&
                            d.state === "draft" &&
                            list.sendEnabled &&
                            list.role === "sender" &&
                            uid !== d.author && (
                              <form onSubmit={submit("queue")}>
                                <input type="hidden" name="item" value={d.id} />
                                {field(
                                  "recipient",
                                  t(
                                    "Retype recipient to approve",
                                    "Empfänger zur Freigabe wiederholen",
                                  ),
                                  "email",
                                )}
                                <button>
                                  {t(
                                    "Approve and queue",
                                    "Freigeben und einreihen",
                                  )}
                                </button>
                              </form>
                            )}
                          {canEdit &&
                            ["draft", "queued"].includes(d.state) &&
                            button(
                              t("Cancel draft or queue", "Abbrechen"),
                              () => edit("cancel", d.id),
                            )}
                          {manager &&
                            d.state === "unknown" &&
                            ["confirmSent", "confirmUnsent"].map((a) => (
                              <form key={a} onSubmit={submit(a)}>
                                <input type="hidden" name="item" value={d.id} />
                                {field(
                                  "evidence",
                                  t("Provider evidence", "Versandnachweis"),
                                )}
                                <button>
                                  {a === "confirmSent"
                                    ? t("Confirm sent", "Versand bestätigt")
                                    : t("Confirm unsent", "Nicht versandt")}
                                </button>
                              </form>
                            ))}
                        </article>
                      )),
                    )}
                  </div>
                </div>
                {section(
                  t("History", "Verlauf"),
                  file.history.map((e) => (
                    <p key={e.seq}>
                      {date(e.at)} · {person(e.actor)} · {e.action} · {e.item}
                    </p>
                  )),
                )}
                {manager &&
                  section(
                    file.status === "closed"
                      ? t("Reopen case", "Akte wieder öffnen")
                      : t("Close case", "Akte abschließen"),
                    <form
                      onSubmit={submit(
                        file.status === "closed" ? "reopen" : "close",
                      )}
                    >
                      {field("reason", t("Reason", "Grund"))}
                      <button>
                        {t("Confirm status change", "Status bestätigen")}
                      </button>
                    </form>,
                  )}
              </div>
            )}
          </>
        )}
      </fieldset>
    </dialog>
  );
}
