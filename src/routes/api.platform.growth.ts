import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { serveGrowthService } from "@/modules/growth/studio.service.server";

import { directoryRequest } from "../../services/growth/directory-live.server.mjs";

export const Route = createFileRoute("/api/platform/growth")({
  server: {
    handlers: {
      POST: ({ request }) =>
        new URL(request.url).searchParams.has("directory")
          ? directoryRequest(request)
          : serveGrowthService(request),
    },
  },
});
