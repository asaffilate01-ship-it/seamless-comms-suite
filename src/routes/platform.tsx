import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "@/components/marketing/Guide";

export const Route = createFileRoute("/platform")({
  head: () => ({
    meta: [
      { title: "Connect — OmniQora" },
      { name: "description", content: "Explore communication workflows and try a sample enquiry." },
      { property: "og:title", content: "Connect — OmniQora" },
      { property: "og:description", content: "Explore communication workflows and try a sample enquiry." },
    ],
  }),
  component: () => <Guide page="/platform" />,
});
