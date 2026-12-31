import { useState } from "react";
import { reviewOrders } from "./service-review";
const example = JSON.stringify(
  [
    {
      source: "hubrise",
      order: {
        id: "sample-1",
        location_id: "store-a",
        channel: "market",
        ref: "order-42",
        status: "new",
      },
    },
    {
      source: "deliverect",
      order: {
        _id: "sample-2",
        location: "shop-a",
        channelLink: "link-a",
        channelOrderId: "order-42",
        status: 10,
      },
    },
    {
      source: "deliverect",
      order: {
        _id: "sample-2",
        location: "shop-a",
        channelLink: "link-a",
        channelOrderId: "order-42",
        status: 100,
      },
    },
  ],
  null,
  2,
);
export function OrderReview() {
  const [out, set] = useState("");
  return (
    <details className="mt-5 rounded-xl border bg-card p-5">
      <summary className="cursor-pointer font-semibold">Order feed review · offline</summary>
      <p className="my-3 text-sm">
        Compare two feeds for the same store and marketplace. Confirm both use the same full
        marketplace order reference. Use redacted examples only. Nothing is sent, saved or routed to
        a kitchen.
      </p>
      <div onChange={() => set("")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            "HubRise location",
            "HubRise channel",
            "Deliverect location",
            "Deliverect channel link",
          ].map((label, i) => (
            <label key={label} className="text-sm">
              {label}
              <input
                id={"feed" + i}
                className="block w-full rounded border bg-background p-2"
                defaultValue={["store-a", "market", "shop-a", "link-a"][i]}
                autoComplete="off"
              />
            </label>
          ))}
        </div>
        <label className="mt-3 block text-sm">
          Order envelopes (JSON)
          <textarea
            id="feedPayload"
            defaultValue={example}
            maxLength={64000}
            autoComplete="off"
            spellCheck={false}
            className="mt-2 h-48 w-full rounded border bg-background p-3 font-mono text-xs"
          />
        </label>
        <button
          type="button"
          className="my-3 min-h-11 rounded-lg bg-primary px-4 text-primary-foreground"
          onClick={() => {
            try {
              const value = (i: number) =>
                (document.getElementById("feed" + i) as HTMLInputElement).value.trim();
              const result = reviewOrders(
                JSON.parse((document.getElementById("feedPayload") as HTMLTextAreaElement).value),
                { location: value(0), channel: value(1) },
                { location: value(2), channel: value(3) },
              );
              set(
                result.references +
                  " unique references · " +
                  result.repeats +
                  " additional events · " +
                  result.conflicts +
                  " dual-feed conflicts · " +
                  result.holds +
                  " cancelled or rejected. " +
                  (result.conflicts
                    ? "Choose one source per channel before activation."
                    : "Review mappings before activation."),
              );
            } catch {
              set(
                "Review stopped. Check the locations, channel identifiers, full order references and supported statuses.",
              );
            }
          }}
        >
          Check batch
        </button>
        <p role="status" className="text-sm">
          {out}
        </p>
      </div>
    </details>
  );
}
