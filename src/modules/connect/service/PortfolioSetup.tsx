import { VoiceDesk } from "./VoiceDesk";
import answers from "../voice-answers.json";
import { useState } from "react";
import { checkExample, orderedProducts, planFor } from "./portfolio";
export function PortfolioSetup({
  channels,
  webhook,
}: {
  webhook: string;
  channels: ReadonlyArray<{ product_key: string }>;
}) {
  const [key, choose] = useState("motoresq");
  const [signal, setSignal] = useState<Parameters<typeof checkExample>[2]>("normal");
  const plan = planFor(key, webhook);
  if (!plan) return null;
  const { onHold, receiver } = plan;
  const count = channels.filter((c) => c.product_key === key).length;
  const sample = checkExample(key, plan.example, signal);
  return (
    <details className="mb-5 min-w-0 rounded-xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold">Business setup and checkout routes</summary>
      <div className="mt-4 grid min-w-0 gap-5 text-sm md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <label className="block font-medium">
            Business
            <select
              className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-2"
              value={key}
              onChange={(e) => {
                choose(e.target.value);
                setSignal("normal");
              }}
            >
              {orderedProducts.map((m) => (
                <option key={m.product} value={m.product}>
                  {planFor(m.product)?.owner}
                </option>
              ))}
            </select>
          </label>
          <p>
            {count} saved in this workspace.{" "}
            {plan.receiptOnly
              ? "Omniqora accepts event receipts only."
              : "Confirm sender ownership and consent separately."}
          </p>
          {plan.preserve && (
            <p className="rounded-lg border p-3 font-medium">
              Keep the existing WhatsApp Business app and chats. Check coexistence eligibility
              before connecting this number.
            </p>
          )}
          <p className="break-words">{plan.next}</p>
          <VoiceDesk key={key} brand={({motoresq:"MotoResQ",skillfinch:"SkillFinch",unipathways:"UniPathway",mealdeck:"MealDeck"} as Record<string,string>)[key] ?? plan.owner} />
          {!onHold && (
            <p className="text-xs text-muted-foreground">
              Check the portfolio, app, WhatsApp Business Account ID, Phone Number ID and approved
              display name in Meta. Keep credentials in the server secret store.
            </p>
          )}
          <p className="break-words text-muted-foreground">
            Registered events · {plan.events.join(", ")}
          </p>
          <p className="font-medium">
            {onHold
              ? "No callback or sender activation"
              : plan.route
                ? "Product callback to verify"
                : receiver
                  ? "Omniqora callback candidate"
                  : "Receiver pending review"}
          </p>
          {receiver && <code className="block break-all text-xs">{receiver}</code>}
          <p className="text-xs text-muted-foreground">
            Use one inbound receiver per sender. This view cannot verify deployment or change
            routing.
          </p>
        </div>
        <div className="min-w-0 space-y-3 self-start rounded-lg bg-muted/50 p-4">
          <strong>Local example · No delivery</strong>
          <p className="break-words">
            {plan.owner} · {plan.example}
          </p>
          <label className="block font-medium">
            Scenario
            <select
              className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-2"
              value={signal}
              onChange={(e) => setSignal(e.target.value as typeof signal)}
            >
              <option value="normal">Expected event</option>
              <option value="duplicate">Duplicate</option>
              <option value="stop">Opt-out</option>
              <option value="mismatch">Wrong sender</option>
            </select>
          </label>
          <p role="status" aria-live="polite">
            {sample.decision}
          </p>
          <p className="text-xs text-muted-foreground">
            This example uses the event catalogue. No customer messages, bookings or payments are
            created.
          </p>
        </div>
      </div>
      {key === "motoresq" && <VoicePreview />}
    </details>
  );
}

function VoicePreview() {
  const [query, setQuery] = useState("");
  const rows = answers.answers.filter(pair =>
    pair.join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section aria-label="MotoResQ AI receptionist" className="mt-5 space-y-3 border-t pt-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">MotoResQ AI receptionist</h3>
        <span className="rounded-md bg-muted px-3 py-1 text-xs">Preview · {answers.version}</span>
      </div>
      <p>Callers can ask for a person immediately. Check safety and language first, then ask for permission to continue. Collect only what the caller can provide safely.</p>
      <p className="text-muted-foreground">Check prices, coverage, booking status and arrival times with staff. This preview cannot answer calls or change your diversion.</p>
      <label className="block font-medium">
        Search reception questions and answers
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Try tyre, location or price"
          className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3"/>
      </label>
      <p role="status">{rows.length ? rows.length + " answers" : "No matching answer. Ask a member of staff."}</p>
      <div className="grid items-start gap-2 md:grid-cols-2">
        {rows.map(([q,a]) => (
          <details key={q} className="rounded-lg border bg-background px-3">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">{q}</summary>
            <p className="pb-3">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
