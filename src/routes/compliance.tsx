import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "@/components/marketing/Guide";

export const Route = createFileRoute("/compliance")({
  head: () => ({
    meta: [
      { title: "Trust and privacy — OmniQora" },
      { name: "description", content: "Prepare questions about data handling, access and human review." },
      { property: "og:title", content: "Trust and privacy — OmniQora" },
      { property: "og:description", content: "Prepare questions about data handling, access and human review." },
    ],
  }),
  component: () => <Guide page="/compliance" />,
});
