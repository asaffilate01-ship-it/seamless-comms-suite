import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { studioNames, type StudioSchool } from "@/modules/education/studio-access";
import { FirstSave } from "./FirstSave";

type Row = { id: string; title: string; revision: number };
const steps = {
  unmapped: "No review plan. Ask the school to assign a solver, moderator and approver.",
  held: "On hold. Check the decision with your academic lead.",
  expired: "Review expired. Request a new plan for this revision.",
  approved: "Academic approval recorded. Publication is a separate step.",
  "awaiting approval": "Waiting for the independent approver.",
  review: "Academic review in progress.",
};

export function StudioInventory({ school }: { school: StudioSchool }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [limit, setLimit] = useState(10);
  const [note, say] = useState("");
  const [detail, show] = useState<{ id: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  function reset() {
    pending.current?.abort();
    setBusy(false);
    setRows([]);
    show(undefined);
    setLimit(10);
    say("Check saved drafts again after the import finishes.");
  }
  async function check(row?: Row) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    if (!row) {
      setRows([]);
      setLimit(10);
    }
    show(undefined);
    setBusy(true);
    say(row ? "Checking this revision…" : "Checking saved drafts…");
    try {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();
      if (error || !session) throw Error();
      const res = await fetch("/api/education/v1", {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          row
            ? {
                institution: school,
                action: "review_status",
                data: { id: row.id, revision: row.revision },
              }
            : { institution: school, action: "inventory" },
        ),
      });
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setRows([]);
        say(
          res.status === 409
            ? "The revision has changed. Check saved drafts again."
            : "Access could not be verified. Check your school role and authenticator.",
        );
        return;
      }
      const body = await res.json();
      if (controller.signal.aborted) return;
      if (body.subject !== session.user.id || body.institution !== school) throw Error();
      if (row) {
        if (
          body.id !== row.id ||
          body.revision !== row.revision ||
          !Object.hasOwn(steps, body.status) ||
          typeof body.interop !== "boolean"
        )
          throw Error();
        const remaining =
          body.status === "review" ? " " + body.remaining + " tasks remaining." : "";
        show({
          id: row.id,
          text:
            steps[body.status as keyof typeof steps] +
            remaining +
            (body.interop ? " Interoperability verified." : " Interoperability pending."),
        });
        say("");
      } else {
        if (
          !Array.isArray(body.rows) ||
          !body.rows.every(
            (r: Row) =>
              typeof r?.title === "string" &&
              typeof r.id === "string" &&
              Number.isSafeInteger(r.revision),
          )
        )
          throw Error();
        setRows(body.rows);
        say(
          body.rows.length
            ? body.rows.length + " visible to this account."
            : "No saved drafts visible to this account.",
        );
      }
    } catch {
      if (!controller.signal.aborted) {
        setRows([]);
        say("Could not verify drafts. Check your connection and try again.");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className="mt-5 min-w-0 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{studioNames[school]} · Saved drafts</h3>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 rounded-lg border px-3 text-sm font-medium"
          onClick={() => void check()}
        >
          Check saved drafts
        </button>
      </div>
      <p role="status" className="my-2 text-sm">
        {note}
      </p>
      {rows.length > 0 && (
        <ul className="divide-y">
          {rows.slice(0, limit).map((row) => (
            <li key={row.id} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">
                  {row.title} · Revision {row.revision}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-11 text-sm underline"
                  aria-label={"Check review for " + row.title}
                  onClick={() => void check(row)}
                >
                  Check review
                </button>
              </div>
              {detail?.id === row.id && (
                <p role="status" className="rounded-lg bg-muted p-3 text-sm">
                  {detail.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {limit < rows.length && (
        <button type="button" className="min-h-11 underline" onClick={() => setLimit(limit + 10)}>
          Show more drafts
        </button>
      )}
      {["skillfinch", "unipathway", "traindirekt"].includes(school) && (
        <FirstSave school={school} onSaved={reset} />
      )}
    </div>
  );
}
