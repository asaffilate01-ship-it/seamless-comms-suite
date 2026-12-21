import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { suggest } from "./sources";

export function Sources({
  tenantId,
  onChoose,
}: {
  tenantId: string;
  onChoose: (title: string, body: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const feeds = useQuery({
    queryKey: ["oq-suggestions", tenantId],
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("communication_events")
        .select("product_key,event_type")
        .eq("tenant_id", tenantId)
        .eq("direction", "source_to_connect")
        .gte("created_at", new Date(Date.now() - 86400000).toISOString())
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw Error("Connect unavailable");
      const results = new Map<
        string,
        NonNullable<ReturnType<typeof suggest>>
      >();
      for (const row of data ?? []) {
        const item = suggest(row.product_key, row.event_type);
        if (item) results.set(item.source, item);
      }
      return [...results.values()];
    },
  });
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Suggestions from Connect</summary>
      <p>
        Based on recent event types in this workspace. Check the intended
        audience and wording before submitting.
      </p>
      {feeds.isError ? (
        <button type="button" onClick={() => feeds.refetch()}>
          Connect unavailable · Retry
        </button>
      ) : feeds.isLoading ? (
        <p>Checking feeds…</p>
      ) : !feeds.data?.length ? (
        <p>No supported events in the last 24 hours.</p>
      ) : (
        feeds.data.map((s) => (
          <div className="oq-item" key={s.source}>
            <small>{s.source}</small>
            <p>{s.body}</p>
            <button type="button" onClick={() => onChoose(s.title, s.body)}>
              Use this wording
            </button>
          </div>
        ))
      )}
    </details>
  );
}
