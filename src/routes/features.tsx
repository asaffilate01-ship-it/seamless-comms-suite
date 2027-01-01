import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "@/components/marketing/Guide";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Products — OmniQora" },
      { name: "description", content: "Compare eight products, explore each workflow and shortlist your requirements." },
      { property: "og:title", content: "Products — OmniQora" },
      { property: "og:description", content: "Compare eight products, explore each workflow and shortlist your requirements." },
    ],
  }),
  component: () => <Guide page="/features" />,
});
