import { createFileRoute } from "@tanstack/react-router";
import { MarketingNav, MarketingFooter } from "@/components/marketing/nav";
import { Badge } from "@/components/ui/badge";

import { translations } from "@/lib/translations";
import { useT, useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/workflow-packs")({
  head: () => ({
    meta: [
      { title: "Workflow packs — OmniQora" },
      {
        name: "description",
        content: "Services for businesses across hospitality, property, care and more.",
      },
      { property: "og:title", content: "Workflow packs — OmniQora" },
      { property: "og:description", content: "Explore services for your industry." },
    ],
  }),
  component: Packs,
});

function Packs() {
  const { lang } = useI18n();
  const packs = (translations[lang].home as { packs: { name: string; desc: string }[] }).packs;
  const t = useT();
  return (
    <div className="min-h-screen">
      <MarketingNav />
      <section className="mx-auto max-w-7xl px-6 pb-20 pt-16">
        <div className="max-w-2xl">
          <Badge variant="outline" className="border-primary/30 bg-primary/5 text-primary">
            {t("packs.badge")}
          </Badge>
          <h1 className="mt-4 font-display text-4xl font-semibold md:text-5xl">
            {t("packs.title")}
          </h1>
          <p className="mt-3 text-muted-foreground">{t("packs.sub")}</p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {packs.map((p) => (
            <article
              key={p.name}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="border-b border-border bg-surface-2 px-6 py-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold">{p.name}</h2>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <MarketingFooter />
    </div>
  );
}
