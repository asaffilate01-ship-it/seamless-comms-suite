import { StudioInventory } from './StudioInventory';
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { studioAccess, studioNames, type StudioSchool } from "@/modules/education/studio-access";
import { DraftDesk } from "@/components/DraftDesk";

export function StudioAccess() {
  const [schools, setSchools] = useState<StudioSchool[]>([]);
  const [selected, select] = useState<StudioSchool>();
  const [message, say] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
      setSchools([]);
      select(undefined);
      say("Session changed. Check school access again.");
    });
    return () => {
      pending.current?.abort();
      pending.current = null;
      data.subscription.unsubscribe();
    };
  }, []);
  async function check() {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setSchools([]);
    select(undefined);
    say("Checking your staff permissions…");
    try {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();
      if (error || !session) throw Error();
      const grants = await studioAccess(
        session.user.id,
        session.access_token,
        AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      );
      if (pending.current !== controller) return;
      setSchools(grants);
      say(
        grants.length
          ? "Choose a school. Export any local proposal before switching or refreshing."
          : "No school grants for this account. Ask your institution to verify your staff role.",
      );
    } catch {
      if (pending.current === controller)
        say("Could not verify access. Check your authenticator in Settings and retry.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section
      className="mb-6 min-w-0 rounded-xl border bg-card p-4"
      aria-label="Private Course Studio"
    >
      <h2 className="text-lg font-semibold">Private Course Studio</h2>
      <p className="my-2 text-sm text-muted-foreground">
        Your staff account has separate school permissions. Verify your authenticator first.
        Checking access never sends course material.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground"
          disabled={busy}
          onClick={check}
        >
          Check school access
        </button>
        <a className="underline" href="/app/settings">
          Authenticator and private import
        </a>
      </div>
      <p className="mt-2 text-sm" role="status">
        {message}
      </p>
      {schools.length > 0 && (
        <label className="mt-3 block">
          School
          <select
            className="mt-1 block min-h-11 w-full max-w-sm rounded-lg border bg-background px-3"
            value={selected ?? ""}
            onChange={(e) => select(schools.find((k) => k === e.target.value))}
          >
            <option value="">Select a school</option>
            {schools.map((k) => (
              <option key={k} value={k}>
                {studioNames[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && <StudioInventory key={`inventory-${selected}`} school={selected} />}
      {selected &&
        (selected === "skillfinch" || selected === "unipathway" || selected === "traindirekt" ? (
          <DraftDesk key={selected} school={selected} />
        ) : (
          <p className="mt-2">
            School access confirmed. No local allocation index is configured for this school.
          </p>
        ))}
    </section>
  );
}
