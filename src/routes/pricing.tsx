import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "@/components/marketing/Guide";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — OmniQora" },
      { name: "description", content: "Compare plan sizes, optional services and guide prices in five currencies." },
      { property: "og:title", content: "Pricing — OmniQora" },
      { property: "og:description", content: "Compare plan sizes, optional services and guide prices in five currencies." },
    ],
  }),
  component: () => <Guide page="/pricing" />,
});
