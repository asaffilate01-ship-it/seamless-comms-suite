import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "@/components/marketing/Guide";

export const Route = createFileRoute("/workflow-packs")({
  head: () => ({
    meta: [
      { title: "Industry guides — OmniQora" },
      { name: "description", content: "See sample workflows for six industries and explore relevant products." },
      { property: "og:title", content: "Industry guides — OmniQora" },
      { property: "og:description", content: "See sample workflows for six industries and explore relevant products." },
    ],
  }),
  component: () => <Guide page="/workflow-packs" />,
});
