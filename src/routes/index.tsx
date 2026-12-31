import products from "../../native/workspace/workflows.json";
import {WorkflowTour} from "@/components/promo/WorkflowTour";
import {takeWorkspace} from "@/components/app/return-path";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BrainCircuit,
  Building2,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  MessagesSquare,
  Network,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PromoHeader, PromoFooter, PromoBottomNav } from "@/components/promo/promo-chrome";
import { WebAppMockup, MobileAppMockup } from "@/components/promo/mockups";
import { PricingSection } from "@/components/promo/pricing-section";
import { Button } from "@/components/ui/button";
import { usePromo } from "@/lib/promo-lang";
import type { PromoLang } from "@/lib/promo-content";
import { capabilitiesContent } from "@/lib/capabilities-content";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OmniQora — One workspace. Every team" },
      {
        name: "description",
        content: "OmniQora connects customer conversations, AI, business intelligence and operational services in one secure platform.",
      },
      { property: "og:title", content: "OmniQora — One workspace. Every team" },
      {
        property: "og:description",
        content: "Connected conversations, intelligence and business services for organisations in the UK, Europe and internationally.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: UnifiedHome,
});

const mergedCopy: Record<PromoLang, {
  eyebrow: string;
  platformTitle: string;
  platformSub: string;
  platformLink: string;
  servicesEyebrow: string;
  servicesTitle: string;
  servicesSub: string;
  serviceLink: string;
  waysTitle: string;
  waysSub: string;
  ways: { title: string; text: string }[];
  previewTitle: string;
  previewSub: string;
  services: { title: string; text: string }[];
}> = {
  de: {
    eyebrow: "VERNETZTE BUSINESS INTELLIGENCE",
    platformTitle: "Ein intelligenter Kern für jede Kundenbeziehung.",
    platformSub: "Kanäle, Kundenkontext, Zusammenarbeit und KI-Unterstützung – übersichtlich an einem Ort.",
    platformLink: "Plattform ansehen",
    servicesEyebrow: "OMNIQORA LEISTUNGEN",
    servicesTitle: "Mehr als Kommunikation.",
    servicesSub: "Ausgewählte Fähigkeiten für bessere Entscheidungen, effizientere Abläufe und nachhaltige Entwicklung.",
    serviceLink: "Bedarf besprechen",
    waysTitle: "So arbeiten Sie mit uns.",
    waysSub: "Starten Sie fokussiert oder verbinden Sie mehrere Fähigkeiten zu einer abgestimmten Lösung.",
    ways: [
      { title: "Plattform", text: "Omnichannel-Kommunikation, KI und Teamarbeit als skalierbarer Service." },
      { title: "Add-ons", text: "Erweitern Sie Ihre bestehende Umgebung um gezielte OmniQora-Fähigkeiten." },
      { title: "Managed Delivery", text: "Begleitete Umsetzung für umfassendere geschäftliche Anforderungen." },
    ],
    previewTitle: "Ein klarer Blick auf das, was zählt.",
    previewSub: "Für Desktop und Mobilgeräte – mit konsistentem Kontext für Ihr Team.",
    services: [
      { title: "Connect & Voice", text: "Kundenkommunikation und professionelle Erreichbarkeit über relevante Kanäle." },
      { title: "AI & Wissen", text: "Praktische Assistenz und fundierte Antworten aus freigegebenem Wissen." },
      { title: "Business360", text: "Ein strukturierter Blick auf Leistung, Chancen und Prioritäten." },
      { title: "Transformation", text: "Übersicht und Unterstützung für komplexe Veränderungsvorhaben." },
      { title: "Governance & Readiness", text: "Nachvollziehbare Kontrollen und Vorbereitung auf anspruchsvolle Beschaffung." },
      { title: "Revenue & Operations", text: "Bessere Verbindung zwischen Kundengewinnung, Leistung und Zahlung." },
    ],
  },
  en: {
    eyebrow: "CONNECTED BUSINESS INTELLIGENCE",
    platformTitle: "One intelligent core for every customer relationship.",
    platformSub: "Channels, customer context, collaboration and AI assistance—clear and connected in one place.",
    platformLink: "Explore the platform",
    servicesEyebrow: "OMNIQORA SERVICES",
    servicesTitle: "Beyond communication.",
    servicesSub: "Selected capabilities for better decisions, stronger operations and sustainable progress.",
    serviceLink: "Discuss your needs",
    waysTitle: "Ways to work with us.",
    waysSub: "Start with one focused capability or connect several into a coordinated solution.",
    ways: [
      { title: "Platform", text: "Omnichannel communication, AI and collaboration as a scalable service." },
      { title: "Add-ons", text: "Extend your existing environment with targeted OmniQora capabilities." },
      { title: "Managed delivery", text: "Guided delivery for broader or more complex business requirements." },
    ],
    previewTitle: "A clear view of what matters.",
    previewSub: "Designed for desktop and mobile, with consistent context for your team.",
    services: [
      { title: "Connect & Voice", text: "Customer communication and professional availability across relevant channels." },
      { title: "AI & Knowledge", text: "Practical assistance and grounded answers from approved business knowledge." },
      { title: "Business360", text: "A structured view of performance, opportunities and priorities." },
      { title: "Transformation", text: "Clarity and support for complex business change." },
      { title: "Governance & Readiness", text: "Visible controls and preparation for demanding procurement requirements." },
      { title: "Revenue & Operations", text: "Connect customer acquisition, delivery and payment more effectively." },
    ],
  },
  tr: {
    eyebrow: "BAĞLANTILI İŞ ZEKÂSI",
    platformTitle: "Her müşteri ilişkisi için tek akıllı merkez.",
    platformSub: "Kanallar, müşteri bağlamı, ekip çalışması ve yapay zekâ desteği tek bir yerde.",
    platformLink: "Platformu keşfedin",
    servicesEyebrow: "OMNIQORA HİZMETLERİ",
    servicesTitle: "İletişimden daha fazlası.",
    servicesSub: "Daha iyi kararlar, güçlü operasyonlar ve sürdürülebilir ilerleme için seçilmiş yetenekler.",
    serviceLink: "İhtiyaçlarınızı görüşün",
    waysTitle: "Bizimle çalışma yolları.",
    waysSub: "Tek bir yetenekle başlayın veya birkaçını koordineli bir çözümde birleştirin.",
    ways: [
      { title: "Platform", text: "Ölçeklenebilir hizmet olarak çok kanallı iletişim, yapay zekâ ve ekip çalışması." },
      { title: "Eklentiler", text: "Mevcut ortamınızı hedefli OmniQora yetenekleriyle genişletin." },
      { title: "Yönetilen teslimat", text: "Daha kapsamlı iş ihtiyaçları için rehberli uygulama." },
    ],
    previewTitle: "Önemli olanın net görünümü.",
    previewSub: "Masaüstü ve mobil için, ekibinizin bağlamını koruyarak tasarlandı.",
    services: [
      { title: "Connect & Voice", text: "İlgili kanallarda müşteri iletişimi ve profesyonel erişilebilirlik." },
      { title: "Yapay Zekâ & Bilgi", text: "Onaylı iş bilgisinden pratik destek ve güvenilir yanıtlar." },
      { title: "Business360", text: "Performans, fırsatlar ve önceliklere yapılandırılmış bakış." },
      { title: "Dönüşüm", text: "Karmaşık iş değişimleri için netlik ve destek." },
      { title: "Yönetişim & Hazırlık", text: "Görünür kontroller ve zorlu satın alma gereksinimlerine hazırlık." },
      { title: "Gelir & Operasyon", text: "Müşteri kazanımı, teslimat ve ödemeyi daha etkili bağlayın." },
    ],
  },
  ar: {
    eyebrow: "ذكاء أعمال مترابط",
    platformTitle: "نواة ذكية واحدة لكل علاقة مع العملاء.",
    platformSub: "القنوات وسياق العميل والتعاون ومساعدة الذكاء الاصطناعي في مكان واحد واضح.",
    platformLink: "استكشف المنصة",
    servicesEyebrow: "خدمات OMNIQORA",
    servicesTitle: "أكثر من مجرد تواصل.",
    servicesSub: "قدرات مختارة لقرارات أفضل وعمليات أقوى وتقدم مستدام.",
    serviceLink: "ناقش احتياجاتك",
    waysTitle: "طرق العمل معنا.",
    waysSub: "ابدأ بقدرة محددة أو اجمع عدة قدرات في حل منسق.",
    ways: [
      { title: "المنصة", text: "تواصل متعدد القنوات وذكاء اصطناعي وتعاون كخدمة قابلة للتوسع." },
      { title: "الإضافات", text: "وسّع بيئتك الحالية بقدرات OmniQora المستهدفة." },
      { title: "التنفيذ المُدار", text: "تنفيذ موجّه لمتطلبات الأعمال الأوسع أو الأكثر تعقيداً." },
    ],
    previewTitle: "رؤية واضحة لما يهم.",
    previewSub: "مصممة للحاسوب والهاتف مع سياق متسق لفريقك.",
    services: [
      { title: "Connect & Voice", text: "تواصل العملاء وتوفر احترافي عبر القنوات المناسبة." },
      { title: "الذكاء الاصطناعي والمعرفة", text: "مساعدة عملية وإجابات موثوقة من معرفة الأعمال المعتمدة." },
      { title: "Business360", text: "رؤية منظمة للأداء والفرص والأولويات." },
      { title: "التحول", text: "وضوح ودعم للتغيير المعقد في الأعمال." },
      { title: "الحوكمة والجاهزية", text: "ضوابط واضحة واستعداد لمتطلبات المشتريات الصارمة." },
      { title: "الإيرادات والعمليات", text: "ربط اكتساب العملاء والتنفيذ والدفع بفاعلية أكبر." },
    ],
  },
  fr: {
    eyebrow: "INTELLIGENCE D’ENTREPRISE CONNECTÉE",
    platformTitle: "Un noyau intelligent pour chaque relation client.",
    platformSub: "Canaux, contexte client, collaboration et assistance IA, réunis clairement au même endroit.",
    platformLink: "Découvrir la plateforme",
    servicesEyebrow: "SERVICES OMNIQORA",
    servicesTitle: "Au-delà de la communication.",
    servicesSub: "Des capacités ciblées pour de meilleures décisions, des opérations solides et un progrès durable.",
    serviceLink: "Discuter de vos besoins",
    waysTitle: "Travaillez avec nous à votre façon.",
    waysSub: "Commencez par une capacité ciblée ou réunissez-en plusieurs dans une solution coordonnée.",
    ways: [
      { title: "Plateforme", text: "Communication omnicanale, IA et collaboration sous forme de service évolutif." },
      { title: "Extensions", text: "Complétez votre environnement avec des capacités OmniQora ciblées." },
      { title: "Livraison gérée", text: "Un accompagnement pour les besoins métier plus larges ou complexes." },
    ],
    previewTitle: "Une vision claire de l’essentiel.",
    previewSub: "Conçue pour ordinateur et mobile, avec un contexte cohérent pour vos équipes.",
    services: [
      { title: "Connect & Voice", text: "Communication client et disponibilité professionnelle sur les canaux pertinents." },
      { title: "IA & Connaissance", text: "Assistance pratique et réponses fondées sur les connaissances approuvées." },
      { title: "Business360", text: "Une vue structurée des performances, opportunités et priorités." },
      { title: "Transformation", text: "Clarté et accompagnement pour les changements complexes." },
      { title: "Gouvernance & Préparation", text: "Contrôles visibles et préparation aux exigences d’achat complexes." },
      { title: "Revenus & Opérations", text: "Mieux relier acquisition client, livraison et paiement." },
    ],
  },
};

const serviceIcons = [ChartNoAxesCombined, Sparkles, MessagesSquare, Building2, ShieldCheck, ChartNoAxesCombined, Network, BrainCircuit];

const capabilityIcons: Record<string, typeof Sparkles> = {
  intelligence: ChartNoAxesCombined,
  genai: Sparkles,
  agentic: BrainCircuit,
  reception: AudioLines,
  transformation: Building2,
  governance: ShieldCheck,
  procurement: BookOpen,
  ecosystem: Network,
};

function UnifiedHome() {
  const navigate = useNavigate();
  useEffect(() => {
    // Providers may fall back to the configured site root. Let the SDK
    // consume the callback before navigating away from this public route.
    const params = new URLSearchParams(window.location.hash.slice(1));
    // Keep recovery fragments on this origin and let the auth page subscribe
    // to PASSWORD_RECOVERY before the SDK consumes the single-use link.
    if (params.get("type") === "recovery" || params.has("error_code")) {
      window.location.replace("/auth" + window.location.hash);
      return;
    }
    if (!params.has("access_token") || !params.has("refresh_token")) return;
    let active = true;
    const finish = async () => {
      let ready = false;
      try {
        const { data, error } = await supabase.auth.getSession();
        ready = !error && Boolean(data.session);
      } catch {
        // Never include provider data in errors, history or redirect targets.
      }
      if (!active || window.location.pathname !== "/") return;
      window.history.replaceState(window.history.state, "", "/");
      void navigate({ to: ready ? takeWorkspace() as "/app" : "/auth", replace: true });
    };
    void finish();
    return () => { active = false; };
  }, [navigate]);
  const { dir, transitioning, lang } = usePromo();
  return (
    <div dir={dir} className="dark min-h-screen bg-background text-foreground transition-opacity duration-200" style={{ opacity: transitioning ? 0.45 : 1 }}>
      <a href="#omniqora-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">{lang === "de" ? "Zum Inhalt springen" : "Skip to main content"}</a>
      <PromoHeader />
      <main id="omniqora-main" tabIndex={-1}>
        <Hero />
        <Platform />
        <Services lang={lang} />
        <Capabilities lang={lang} />
        <ProductPreview lang={lang} />

        <WaysToWork lang={lang} />
        <PricingSection lang={lang} />
        <Faq />
        <ContactSection />
      </main>
      <PromoFooter />
      <PromoBottomNav />
    </div>
  );
}

function scrollToSection(id: string) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
}

function Hero() {
  const { c, lang } = usePromo();
  const copy = mergedCopy[lang];
  const open = {en:"Open workspace",de:"Arbeitsbereich öffnen",fr:"Ouvrir mon espace",tr:"Çalışma alanını aç",ar:"افتح مساحة العمل"}[lang];
  return (
    <section id="top" className="border-b border-border bg-[#0c1635]">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_1.02fr] lg:gap-14 lg:py-20">
        <div className="min-w-0">
          <p className="mb-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#86e5d8]">{copy.eyebrow}</p>
          <h1 className="font-display text-[clamp(2.5rem,5vw,4.6rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-white [overflow-wrap:anywhere]">
            {c.hero.titleA} <span className="block text-[#82f5e6]">{c.hero.titleB}</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-[#c2cee5]">{c.hero.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#workflows" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#38efda] px-5 py-3 font-semibold text-[#0b2335] hover:bg-white" onClick={() => document.getElementById("workflows")?.focus({preventScroll:true})}>{c.hero.ctaPrimary}<ArrowRight size={18}/></a>
            <a href="/app" className="inline-flex min-h-12 items-center rounded-xl border border-[#6b7c9e] px-5 py-3 font-semibold text-white hover:bg-white/10">{open}</a>
          </div>
        </div>
        <WorkflowTour lang={lang}/>
      </div>
    </section>
  );
}

function Platform() {
  const { c, lang } = usePromo();
  const copy = mergedCopy[lang];
  const cards = c.features.items.slice(0, 4);
  return (
    <section id="platform" className="scroll-mt-24 border-b border-border py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-end">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{c.nav.features}</p><h2 className="mt-4 font-display text-4xl font-semibold leading-tight sm:text-5xl">{copy.platformTitle}</h2></div>
          <div className="lg:pb-1"><p className="max-w-2xl text-base leading-7 text-muted-foreground">{copy.platformSub}</p><button type="button" onClick={() => scrollToSection("screens")} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-sidebar-primary hover:text-accent">{copy.platformLink}<ArrowRight className="h-4 w-4" /></button></div>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {cards.map((card, index) => {
            const Icon = [MessagesSquare, Sparkles, AudioLines, ShieldCheck][index] ?? Sparkles;
            return <article key={card.title} className={`group border border-border bg-surface/55 p-6 transition hover:-translate-y-1 hover:border-primary/60 ${index === 0 ? "md:col-span-2" : ""}`}><span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-sidebar-primary"><Icon className="h-5 w-5" /></span><h3 className="mt-6 text-xl font-semibold">{card.title}</h3><p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">{card.desc}</p></article>;
          })}
        </div>
      </div>
    </section>
  );
}

function Services({ lang }: { lang: PromoLang }) {
  const copy = mergedCopy[lang];
  return (
    <section id="services" className="scroll-mt-24 bg-surface-2 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{copy.servicesEyebrow}</p><h2 className="mt-4 font-display text-4xl font-semibold sm:text-5xl">{copy.servicesTitle}</h2><p className="mt-5 text-base leading-7 text-muted-foreground">{copy.servicesSub}</p></div>
        <div className="mt-12 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-2 lg:grid-cols-4">
          {products.map((service, index) => { const Icon = serviceIcons[index] ?? Sparkles; return <article key={service.path} className="group bg-background p-7 transition hover:bg-surface"><div className="flex items-start justify-between"><Icon className="h-6 w-6 text-sidebar-primary" /><span className="text-xs text-muted-foreground">0{index + 1}</span></div><h3 className="mt-10 text-xl font-semibold">OmniQora {service.labels[lang]}</h3><p className="mt-3 text-sm leading-7 text-muted-foreground">{service.description[lang]}</p></article>; })}
        </div>
        <Button onClick={() => scrollToSection("access")} className="mt-8 rounded-lg">{copy.serviceLink}<ArrowRight /></Button>
      </div>
    </section>
  );
}

function Capabilities({ lang }: { lang: PromoLang }) {
  const copy = capabilitiesContent[lang];
  return (
    <section id="capabilities" className="scroll-mt-24 border-y border-border py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{copy.eyebrow}</p>
          <h2 className="mt-4 font-display text-4xl font-semibold sm:text-5xl">{copy.title}</h2>
          <p className="mt-5 text-base leading-7 text-muted-foreground">{copy.sub}</p>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {copy.groups.map((group, index) => {
            const Icon = capabilityIcons[group.key] ?? Sparkles;
            const wide = group.key === "ecosystem";
            return (
              <article
                key={group.key}
                className={`rounded-xl border border-border bg-surface/55 p-6 transition hover:-translate-y-1 hover:border-primary/60 ${wide ? "md:col-span-2 xl:col-span-4" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-sidebar-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                </div>
                <h3 className="mt-6 text-xl font-semibold">{group.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{group.intro}</p>
                <ul className={`mt-5 grid gap-3 ${wide ? "sm:grid-cols-2 xl:grid-cols-4" : ""}`}>
                  {group.items.map((item) => (
                    <li key={item.name} className="flex gap-2.5">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />
                      <span className="text-sm leading-6">
                        <span className="font-medium text-foreground">{item.name}</span>
                        <span className="text-muted-foreground"> — {item.text}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
        <p className="mt-8 max-w-4xl text-xs leading-6 text-muted-foreground">{copy.note}</p>
      </div>
    </section>
  );
}

function ProductPreview({ lang }: { lang: PromoLang }) {
  const copy = mergedCopy[lang];
  return (
    <section id="screens" className="scroll-mt-24 border-y border-border py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-[1fr_1.6fr] lg:items-center">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">OMNIQORA ONE</p><h2 className="mt-4 font-display text-4xl font-semibold leading-tight sm:text-5xl">{copy.previewTitle}</h2><p className="mt-5 text-base leading-7 text-muted-foreground">{copy.previewSub}</p><div className="mt-9 hidden lg:block"><MobileAppMockup /></div></div>
        <WebAppMockup />
      </div>
    </section>
  );
}

function WaysToWork({ lang }: { lang: PromoLang }) {
  const copy = mergedCopy[lang];
  return <section id="solutions" className="scroll-mt-24 bg-surface-2 py-20 sm:py-28"><div className="mx-auto max-w-7xl px-6"><div className="grid gap-8 lg:grid-cols-2"><h2 className="font-display text-4xl font-semibold sm:text-5xl">{copy.waysTitle}</h2><p className="text-base leading-7 text-muted-foreground">{copy.waysSub}</p></div><div className="mt-12 grid gap-8 md:grid-cols-3">{copy.ways.map((way, index) => <article key={way.title} className="border-t-2 border-primary pt-6"><span className="text-xs text-sidebar-primary">0{index + 1}</span><h3 className="mt-5 text-2xl font-semibold">{way.title}</h3><p className="mt-3 text-sm leading-7 text-muted-foreground">{way.text}</p></article>)}</div></div></section>;
}

function Faq() {
  const { c } = usePromo();
  const [open, setOpen] = useState<number | null>(0);
  return <section id="faq" className="scroll-mt-24 border-y border-border py-20 sm:py-28"><div className="mx-auto max-w-4xl px-6"><h2 className="font-display text-4xl font-semibold sm:text-5xl">{c.faq.title}</h2><p className="mt-4 text-muted-foreground">{c.faq.sub}</p><div className="mt-10 divide-y divide-border border-y border-border">{c.faq.items.map((item, index) => { const expanded = open === index; return <div key={item.q}><button type="button" onClick={() => setOpen(expanded ? null : index)} className="flex w-full items-center justify-between gap-6 py-6 text-start" aria-expanded={expanded}><span className="font-semibold">{item.q}</span><ChevronDown className={`h-5 w-5 shrink-0 text-sidebar-primary transition ${expanded ? "rotate-180" : ""}`} /></button>{expanded && <p className="max-w-3xl pb-6 text-sm leading-7 text-muted-foreground">{item.a}</p>}</div>; })}</div></div></section>;
}

function ContactSection() {
  const { c, lang } = usePromo();
  const signIn = {en:"Sign in",de:"Anmelden",tr:"Giriş yap",ar:"تسجيل الدخول",fr:"Connexion"}[lang];
  return <section id="access" className="scroll-mt-24 bg-[#132654]">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-8 px-6 py-16">
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">{c.cta.title}</h2>
        <p className="mt-4 text-[#d4dff4]">{c.cta.sub}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a className="rounded-xl bg-white px-5 py-3 font-semibold text-[#142551]" href="mailto:hallo@omniqora.com?subject=OmniQora%20enquiry">{c.cta.button}</a>
        <a className="rounded-xl border border-[#9cacd5] px-5 py-3 font-semibold text-white" href="/auth">{signIn}</a>
      </div>
    </div>
  </section>;
}
