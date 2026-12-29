import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { educationRequest, educationHealth, educationIdentity } from "@/modules/education/education.server";

export const Route = createFileRoute("/api/education/v1")({
  server: { handlers: { GET: ({ request }) => new URL(request.url).searchParams.get("mode") === "identity" ? educationIdentity() : educationHealth(), POST: ({ request }) => educationRequest(request) } },
});
