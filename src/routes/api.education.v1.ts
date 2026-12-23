import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { educationRequest, educationHealth } from "@/modules/education/education.server";

export const Route = createFileRoute("/api/education/v1")({
  server: { handlers: { GET: educationHealth, POST: ({ request }) => educationRequest(request) } },
});
