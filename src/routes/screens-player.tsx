import { createFileRoute } from "@tanstack/react-router";
import { ScreenPlayer } from "@/modules/screens/Player";
export const Route = createFileRoute("/screens-player")({
  component: ScreenPlayer,
  head: () => ({
    meta: [
      { title: "Omniqora Screens" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});
