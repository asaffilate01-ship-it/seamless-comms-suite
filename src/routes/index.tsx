import {ShortlistProvider, SaveProduct, Comparison, useShortlist} from "@/components/promo/Shortlist";
import { productText,searchTerms,publicLabels } from "@/components/promo/PublicSearch";
import products from "../../native/workspace/workflows.json";
import "@/components/promo/atlas.css";
import {WorkflowTour,workflowCopy} from "@/components/promo/WorkflowTour";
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
    eyebrow: "OMNIQORA ONE",
    platformTitle: "Ein intelligenter Kern für jede Kundenbeziehung.",
    platformSub: "Kanäle, Kundenkontext, Zusammenarbeit und KI-Unterstützung – übersichtlich an einem Ort.",
    platformLink: "Plattform ansehen",
    servicesEyebrow: "OMNIQORA LEISTUNGEN",
    servicesTitle: "Ihr Arbeitsbereich.",
    servicesSub: "Nach Aufgabe oder Team suchen, einen Ablauf ansehen und direkt im Arbeitsbereich anmelden.",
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
    eyebrow: "OMNIQORA ONE",
    platformTitle: "Where the next step is clear.",
    platformSub: "See the conversation, who owns it and what needs your approval before a reply goes out.",
    platformLink: "Explore the platform",
    servicesEyebrow: "OMNIQORA SERVICES",
    servicesTitle: "Find the right workspace.",
    servicesSub: "Search by task or team. Expand a service to see how it works, then sign in to pick up your work.",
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
    <div dir={dir} className="oq-atlas dark min-h-screen bg-background text-foreground transition-opacity duration-200" style={{ opacity: transitioning ? 0.45 : 1 }}>
      <a href="#omniqora-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">{{en:"Skip to main content",de:"Zum Inhalt springen",fr:"Aller au contenu",tr:"İçeriğe geç",ar:"انتقل إلى المحتوى"}[lang]}</a>
      <PromoHeader />
      <ShortlistProvider><main id="omniqora-main" tabIndex={-1}>
        <Hero />
        <Comparison lang={lang} />
        <Services lang={lang} />
        <Platform />
        <Capabilities lang={lang} />
        <ProductPreview lang={lang} />

        <WaysToWork lang={lang} />
        <PricingSection lang={lang} />
        <Faq />
        <ContactSection />
      </main></ShortlistProvider>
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
  return (
    <section id="top" className="oq-lead">
      <svg viewBox="0 0 840 700" className="oq-weave" fill="none" aria-hidden="true">
        <defs><linearGradient id="oq-thread" x1="0" y1="0" x2="1" y2=".7"><stop stopColor="#567aff"/><stop offset=".5" stopColor="#859bff"/><stop offset="1" stopColor="#40f4cf"/></linearGradient></defs>
        <g stroke="url(#oq-thread)" strokeWidth="1.4">
        {Array.from({length:58},(_,i)=><path key={i} d={`M ${105+i*3} 385 C ${-40+i*5} ${90+i*4} ${550-i*4} ${-210+i*8} ${720-i*2} ${224+i*2} S ${215+i*5} ${880-i*6} ${105+i*3} 385 Z`}/>)}
        {Array.from({length:40},(_,i)=><path key={i} d={`M -120 ${735-i*3} Q 90 ${390+i*6} 390 ${487+i} T 930 ${358+i*10}`}/>)}
        </g>
      </svg>
      <div className="oq-stage">
        <div className="oq-words">
          <p className="oq-kicker">{copy.eyebrow}</p>
          <h1 className="font-display">
            {c.hero.titleA} <span className="block">{c.hero.titleB}</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-[#c2cee5]">{c.hero.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#workflows" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#38efda] px-5 py-3 font-semibold text-[#0b2335] hover:bg-white" onClick={() => document.getElementById("workflows")?.focus({preventScroll:true})}>{c.hero.ctaPrimary}<ArrowRight size={18}/></a>
            <a href="#screens" className="inline-flex min-h-12 items-center rounded-xl border border-[#6b7c9e] px-5 py-3 font-semibold text-white hover:bg-white/10">{publicLabels[lang][4]}</a>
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
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {cards.map((card, index) => {
            const Icon = [MessagesSquare, Sparkles, AudioLines, ShieldCheck][index] ?? Sparkles;
            return <article key={card.title} className={`group border border-border bg-surface/55 p-6 transition hover:-translate-y-1 hover:border-primary/60 `}><span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-sidebar-primary"><Icon className="h-5 w-5" /></span><h3 className="mt-6 text-xl font-semibold">{card.title}</h3><p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">{card.desc}</p></article>;
          })}
        </div>
      </div>
    </section>
  );
}

function Services({ lang }: { lang: PromoLang }) {
  const copy = mergedCopy[lang];
  const [query,setQuery]=useState("");
  const [search,clear,empty] = {en:["Search services and tasks","Clear","No matches. Try another task."],de:["Leistungen und Aufgaben suchen","Löschen","Keine Treffer. Andere Aufgabe suchen."],fr:["Rechercher un service ou une tâche","Effacer","Aucun résultat. Essayez une autre tâche."],tr:["Hizmet veya görev ara","Temizle","Sonuç yok. Başka bir görev deneyin."],ar:["ابحث عن خدمة أو مهمة","مسح","لا نتائج. جرّب مهمة أخرى."]}[lang];
  const terms=searchTerms(query,lang).split(/\s+/);
  const matches=products.map((service,index)=>({service,index})).filter(({service})=>{
    const text=searchTerms(productText(service,lang),lang);
    return terms.every(term=>text.includes(term));
  });
  return <section id="services" className="oq-directory">
    <div className="oq-directory-inner">
      <div><p className="oq-kicker">{copy.servicesEyebrow}</p><h2>{copy.servicesTitle}</h2><p>{copy.servicesSub}</p>
        <a href="/workflow-packs">{publicLabels[lang][2]} <ArrowRight size={18}/></a>
        <a href="#capabilities">{capabilitiesContent[lang].nav} <ArrowRight size={18}/></a>
        <a href="#access">{copy.serviceLink} <ArrowRight size={18}/></a>
      </div>
      <div>
        <div className="oq-find"><input type="search" aria-label={search} placeholder={search} value={query} onChange={event=>setQuery(event.target.value)}/>
        {query&&<button type="button" onClick={e=>{setQuery("");e.currentTarget.parentElement?.querySelector("input")?.focus()}}>{clear}</button>}
        <span role="status">{matches.length ? matches.length+" / "+products.length : <span className="sr-only">{empty}</span>}</span></div>
        {!matches.length&&<p className="py-6">{empty}</p>}
        {matches.map(({service,index})=>{const Icon=serviceIcons[index]??Sparkles;return <details key={service.path}>
          <summary><Icon size={21} aria-hidden/>{service.labels[lang]}<ChevronDown size={20} aria-hidden/></summary>
          <div><p>{service.description[lang]}</p><ol>{service.steps[lang].map(step=><li key={step}>{step}</li>)}</ol>
          <a href={service.path}>{workflowCopy[lang][1]} · {service.labels[lang]} <ArrowRight size={17}/></a><SaveProduct path={service.path} lang={lang}/></div>
        </details>})}
      </div>
    </div>
  </section>
}

const productSets: Record<string,string[]> = {
  reception: ["Connect", "Intelligence"],
  ecosystem: ["One", "Connect"],
  procurement: ["Learning", "One"],
  governance: ["Accounts", "Insight"],
  intelligence: ["Growth", "Buzz"],
};

function Capabilities({ lang }: { lang: PromoLang }) {
  const copy = capabilitiesContent[lang];
  const shortlist = useShortlist(lang);
  const [chosen, setChosen] = useState<string[]>([]);
  const [title, prompt, result, draft, reset, sales, campaign] = {
    en:["What does your team need?", "Choose one or more areas to see which products fit.", "Suggested products", "Draft an enquiry", "Clear choices", "Sales and marketing", "Find prospects, prepare campaigns and review creative work before publishing."],
    de:["Was braucht Ihr Team?", "Wählen Sie einen oder mehrere Bereiche für passende Vorschläge.", "Passende Produkte", "Anfrage entwerfen", "Auswahl löschen", "Vertrieb und Marketing", "Kontakte finden, Kampagnen planen und Inhalte vor der Veröffentlichung prüfen."],
    fr:["De quoi votre équipe a-t-elle besoin ?", "Choisissez un ou plusieurs domaines pour découvrir les produits adaptés.", "Produits suggérés", "Préparer un e-mail", "Tout effacer", "Ventes et marketing", "Identifiez des prospects, préparez des campagnes et vérifiez vos contenus avant publication."],
    tr:["Ekibinizin neye ihtiyacı var?", "Uygun ürünleri görmek için bir veya daha fazla alan seçin.", "Önerilen ürünler", "E-posta taslağı hazırla", "Seçimi temizle", "Satış ve pazarlama", "Potansiyel müşterileri bulun, kampanyalar hazırlayın ve içerikleri yayından önce inceleyin."],
    ar:["ماذا يحتاج فريقك؟", "اختر مجالاً أو أكثر لعرض المنتجات المناسبة.", "المنتجات المقترحة", "إعداد رسالة استفسار", "مسح الاختيارات", "المبيعات والتسويق", "ابحث عن عملاء محتملين وجهّز الحملات وراجع المحتوى قبل نشره."],
  }[lang];
  const areas = [...copy.groups, {key:"intelligence",title:sales,intro:campaign}];
  const selected = areas.filter(a=>chosen.includes(a.key));
  const names = new Set(chosen.flatMap(key=>productSets[key]));
  const matches = products.filter(p=>names.has(p.labels.en));
  const brief = [...selected.map(a=>a.title), "", result, ...matches.map(p=>"OmniQora "+p.labels[lang])].join("\r\n");
  return <section id="capabilities" className="oq-fit">
    <div>
      <div>
        <p className="oq-kicker">{copy.nav}</p>
        <h2>{title}</h2>
        <p>{prompt}</p>
        <div role="group" aria-label={title}>
          {areas.map(area=>{
            const Icon=capabilityIcons[area.key] ?? Sparkles;
            const on=chosen.includes(area.key);
            return <button type="button" key={area.key} aria-pressed={on}
              onClick={()=>setChosen(on?chosen.filter(k=>k!==area.key):[...chosen,area.key])}>
              <Icon size={20} aria-hidden/>{area.title}<span>{on&&<Check size={16} aria-hidden/>}</span>
            </button>
          })}
        </div>
      </div>
      <div className="oq-brief">
        <div aria-live="polite">
          {chosen.length===0 ? <>
            <img alt="" width="96" height="96" src="/brand/omniqora-mark.svg"/>
            <h3>{copy.title}</h3><p>{prompt}</p>
          </> : <>
            {selected.map(a=><p key={a.key}>{a.intro}</p>)}
            <h3>{result}</h3>
            {matches.map(p=><a href={p.path} key={p.path} aria-label={workflowCopy[lang][1]+" · "+p.labels[lang]}>
              {p.labels[lang]} <ArrowRight size={17} aria-hidden/>
            </a>)}
          </>}
        </div>
        <p>{copy.note}</p>
        {chosen.length>0&&<footer>
          <a href={"mailto:hello@itechlounge.co.uk?subject="+encodeURIComponent("OmniQora · "+copy.nav)+"&body="+encodeURIComponent(brief)}>{draft}<ArrowRight size={17} aria-hidden/></a>
          <a href="#compare" onClick={()=>shortlist.state?.add(matches.map(p=>p.path))}>{shortlist.suggestions}<ArrowRight size={17} aria-hidden/></a>
          <button type="button" onClick={()=>{setChosen([]);document.querySelector<HTMLButtonElement>(".oq-fit [role=group] button")?.focus()}}>{reset}</button>
        </footer>}
      </div>
    </div>
  </section>;
}

function ProductPreview({ lang }: { lang: PromoLang }) {
  const { c } = usePromo();
  const [step, setStep] = useState(0);
  const [label, title, info, request, review, reply, next, restart] = {
    en:["Interactive demo", "From enquiry to booking", "Follow a sample conversation. Nothing is sent or booked.", "Enquiry", "Suggestion", "Reply", "Next step", "Start again"],
    de:["Interaktive Demo", "Von der Anfrage zur Buchung", "Beispielgespräch ohne Versand oder Buchung.", "Anfrage", "Vorschlag", "Antwort", "Weiter", "Neu starten"],
    fr:["Démo interactive", "De la demande à la réservation", "Conversation fictive, sans envoi ni réservation.", "Demande", "Suggestion", "Réponse", "Étape suivante", "Recommencer"],
    tr:["Etkileşimli demo", "Talepten rezervasyona", "Örnek konuşma. Mesaj gönderilmez veya rezervasyon yapılmaz.", "Talep", "Öneri", "Yanıt", "Sonraki adım", "Baştan başla"],
    ar:["عرض تفاعلي", "من الاستفسار إلى الحجز", "محادثة تجريبية لا ترسل رسائل ولا تنشئ حجوزات.", "الاستفسار", "الاقتراح", "الرد", "الخطوة التالية", "البدء مجددًا"],
  }[lang];
  const mock = c.mock;
  const [handoff,assign]=useState(false);
  const [human,explanation,back]={
    en:["Ask a colleague","A team member would check availability and reply. No request has been assigned.","Back to suggestion"],
    de:["Team fragen","Ein Teammitglied würde die Verfügbarkeit prüfen und antworten. Keine Zuweisung erfolgt.","Zurück zum Vorschlag"],
    fr:["Demander à un collègue","Un collègue vérifierait les disponibilités et répondrait. Aucune demande attribuée.","Revoir la suggestion"],
    ar:["طلب مراجعة بشرية","سيتحقق أحد أعضاء الفريق من التوفر ويرد. لم يتم إسناد أي طلب.","العودة للاقتراح"],
    tr:["Ekibe sor","Ekip müsaitliği kontrol edip yanıt verir. Herhangi bir görev atanmadı.","Öneriye dön"],
  }[lang];
  return (
    <section id="screens" className="oq-example">
      <div>
        <div>
          <p className="oq-kicker">{label}</p>
          <h2>{title}</h2>
          <p>{info}</p>
          <div role="group" aria-label={label}>
            {[request, review, reply].map((name, i) => (
              <button type="button" key={i} aria-pressed={step === i} onClick={() => {assign(false);setStep(i)}}>
                <span>0{i+1}</span>{name}
              </button>
            ))}
          </div>
        </div>
        <div className="oq-case">
          <div className="oq-person">
            <MessagesSquare aria-hidden />
            <div><strong>{mock.conversations[0].name}</strong><p>{mock.caseTitle}</p></div>
          </div>
          <div aria-live="polite" aria-atomic="true">
            {mock.messages.slice(0,step===2 ? undefined : 1).map((message,i) =>
              <p key={i} className={message.out ? "oq-out" : "oq-in"}>{message.text}</p>
            )}
            {step===1 && <div className="oq-suggestion">
              <strong><Sparkles size={17} aria-hidden/>{handoff?human:mock.aiLabel}</strong>
              {handoff?explanation:mock.aiSuggestion}
            </div>}
          </div>
          {step===1&&<button type="button" className="oq-human" onClick={()=>assign(!handoff)}>{handoff?back:human}</button>}
          <button type="button" onClick={()=>{setStep(handoff?0:(step+1)%3);assign(false)}}>
            {step===2||handoff ? restart : next}<ArrowRight size={18} aria-hidden/>
          </button>
        </div>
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
        <a className="rounded-xl bg-white px-5 py-3 font-semibold text-[#142551]" href="mailto:hello@itechlounge.co.uk?subject=OmniQora%20enquiry">{c.cta.button}</a>
        <a className="rounded-xl border border-[#9cacd5] px-5 py-3 font-semibold text-white" href="/auth">{signIn}</a>
      </div>
    </div>
  </section>;
}
