import type { SupabaseClient } from "@supabase/supabase-js";
import type { Snapshot } from "./flow";
// Pending database migration. Keep the privileged client surface restricted to this module.
type Entry = {
  tenant_id: string;
  product: string;
  external_id: string;
  scope_id: string;
  binding_id: string;
  sender_hash: string;
  session_id: string;
  revision: number;
  event_id: string;
  digest: string;
  kind: string;
  snapshot: Snapshot;
  recorded_at: string;
};
type Authority = { p_tenant: string; p_product: string; p_external: string };
type Schema = {
  Tables: {
    connect_service_journal: { Row: Entry; Insert: never; Update: never; Relationships: [] };
  };
  Views: Record<never, never>;
  Functions: {
    connect_authorised: { Args: Authority & { p_capability: string }; Returns: boolean };
    connect_service_append: {
      Args: Authority & {
        p_scope: string;
        p_binding: string;
        p_sender: string;
        p_session: string;
        p_revision: number;
        p_event: string;
        p_digest: string;
        p_kind: string;
        p_snapshot: Snapshot;
        p_limit: number;
      };
      Returns: number;
    };
  };
};
export type ServiceDB = SupabaseClient<{ public: Schema }>;
