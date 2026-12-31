import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { createPersonalWorkspace } from "@/lib/tenant.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BookOpen, ShieldCheck } from "lucide-react";

export function WorkspaceEntry({ de, failed }: { de: boolean; failed: boolean }) {
  const create = useServerFn(createPersonalWorkspace);
  const submitting = useRef(false);
  const [state, setState] = useState<"idle" | "saving" | "unknown">("idle");
  const [name, setName] = useState("");
  const tx = (en: string, german: string) => (de ? german : en);
  return (
    <section
      aria-labelledby="entry-title"
      className="mx-auto mb-6 max-w-3xl rounded-2xl border bg-card p-5 shadow-sm sm:p-8"
    >
      <h2 id="entry-title" className="text-xl font-semibold">
        {tx("Your account is signed in", "Sie sind angemeldet")}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {tx(
          "Teaching staff can verify their identity and open their courses here. School access is managed separately.",
          "Lehrkräfte können sich hier verifizieren und ihre Kurse öffnen. Schulzugänge werden separat verwaltet.",
        )}
      </p>
      <div className="my-5 grid gap-3 sm:grid-cols-2">
        <a
          href="/app/settings#factor-title"
          className="flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 font-medium hover:bg-muted"
        >
          <ShieldCheck aria-hidden className="size-5 shrink-0" />
          {tx("Set up or verify authenticator", "Authentifizierung prüfen")}
        </a>
        <a
          href="/app/education"
          className="flex min-h-12 items-center gap-3 rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground"
        >
          <BookOpen aria-hidden className="size-5 shrink-0" />
          {tx("Open Course Studio", "Kursstudio öffnen")}
        </a>
      </div>
      {failed || state === "unknown" ? (
        <p role="alert">
          {tx(
            "Workspace access could not be confirmed.",
            "Der Zugriff konnte nicht bestätigt werden.",
          )}
        </p>
      ) : (
        <>
          <p className="text-sm">
            {tx(
              "No business workspace is linked. If you belong to a team, ask its administrator to add your account.",
              "Kein Arbeitsbereich verknüpft. Bitten Sie die Teamleitung, Ihr Konto hinzuzufügen.",
            )}
          </p>
          <details className="mt-4 border-t">
            <summary className="cursor-pointer py-3 font-medium">
              {tx("Start a separate workspace", "Eigenen Arbeitsbereich einrichten")}
            </summary>
            <form
              className="grid gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (submitting.current || !name.trim()) return;
                submitting.current = true;
                setState("saving");
                try {
                  await create({ data: { name: name.trim(), confirmSeparateWorkspace: true } });
                  window.location.reload();
                } catch {
                  setState("unknown");
                }
              }}
            >
              <label className="text-sm font-medium">
                {tx("Workspace name", "Name des Arbeitsbereichs")}
                <Input
                  required
                  maxLength={100}
                  value={name}
                  disabled={state === "saving"}
                  className="mt-1"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <p className="text-sm text-muted-foreground">
                {tx(
                  "This creates an empty workspace for your own business. It does not grant access to existing organisations.",
                  "Sie erstellen einen leeren Arbeitsbereich für Ihr Unternehmen. Sie erhalten keinen Zugriff auf bestehende Organisationen.",
                )}
              </p>
              <Button type="submit" disabled={!name.trim() || state === "saving"}>
                {state === "saving"
                  ? tx("Creating…", "Wird erstellt…")
                  : tx("Create workspace", "Arbeitsbereich erstellen")}
              </Button>
            </form>
          </details>
        </>
      )}
      <a
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        href="/app"
      >
        {tx("Recheck membership", "Mitgliedschaft erneut prüfen")}
      </a>
    </section>
  );
}
