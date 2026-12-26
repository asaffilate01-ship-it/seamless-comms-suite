import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { serveConnectEvent } from "@/modules/connect/connect.server";

export const Route = createFileRoute("/api/integrations/connect/events")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("x-connect-operation") === "service-v1") {
          const { handleService, openJournal } =
            await import("@/modules/connect/service/api.server");
          return handleService(request, openJournal);
        }
        return serveConnectEvent(request);
      },
    },
  },
});
