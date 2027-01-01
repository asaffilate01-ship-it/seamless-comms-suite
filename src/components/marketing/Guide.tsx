import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { MarketingNav, MarketingFooter } from "./nav";
import { publicLabels } from "@/components/promo/PublicSearch";
import { usePromo } from "@/lib/promo-lang";
import { pricingContent } from "@/lib/pricing-content";
import {
  ShortlistProvider,
  Comparison,
  SaveProduct,
} from "@/components/promo/Shortlist";
import { PricingSection } from "@/components/promo/pricing-section";
import { workflowCopy } from "@/components/promo/WorkflowTour";
import products from "../../../native/workspace/workflows.json";
import "@/components/promo/atlas.css";

const guideText = {
  en: [
    "See what each team can do. Shortlist products for a quote or sign in to open your workspace.",
    "Choose an industry to explore a sample process. We confirm availability and setup before activation.",
    "Prepare for a data protection review. Select the topics to discuss and draft an enquiry. This checklist does not certify compliance.",
    "Where will data be stored and processed?",
    "Who can access records and approve actions?",
    "How long are records kept and how are they deleted?",
    "Which suppliers and terms apply?",
    "How will consent and withdrawal be recorded?",
    "What happens when a case needs human review?",
    "Draft enquiry",
    "Example workflow",
    "Suggested products",
    "Open workspace",
    "Your selections stay on this page until you leave.",
  ],
  de: [
    "Produkte für eine Anfrage auswählen oder im Arbeitsbereich anmelden.",
    "Branche wählen und einen Beispielablauf ansehen. Verfügbarkeit und Einrichtung klären wir vor der Aktivierung.",
    "Wählen Sie Fragen für Ihr Datenschutzgespräch. Die Liste ist kein Konformitätsnachweis.",
    "Wo werden Daten gespeichert und verarbeitet?",
    "Wer hat Zugriff und darf Aktionen freigeben?",
    "Wie lange werden Daten aufbewahrt und wie werden sie gelöscht?",
    "Welche Dienstleister und Bedingungen gelten?",
    "Wie werden Einwilligung und Widerruf erfasst?",
    "Wann übernimmt eine Person die Prüfung?",
    "Anfrage entwerfen",
    "Beispielablauf",
    "Passende Produkte",
    "Arbeitsbereich öffnen",
    "Ihre Auswahl gilt nur für diese Seite.",
  ],
  fr: [
    "Sélectionnez des produits pour un devis ou connectez-vous à votre espace.",
    "Choisissez un secteur pour explorer un exemple. Nous confirmons les services disponibles avant activation.",
    "Préparez vos questions sur les données. Cette liste ne certifie pas la conformité.",
    "Où sont stockées et traitées les données ?",
    "Qui peut consulter les dossiers et approuver les actions ?",
    "Comment sont gérées la conservation et la suppression ?",
    "Quels prestataires et conditions s’appliquent ?",
    "Comment enregistrer le consentement et son retrait ?",
    "Quand une personne intervient-elle ?",
    "Préparer un e-mail",
    "Exemple de parcours",
    "Produits suggérés",
    "Ouvrir mon espace",
    "Votre sélection reste sur cette page jusqu’à votre départ.",
  ],
  tr: [
    "Teklif için ürün seçin veya çalışma alanınıza giriş yapın.",
    "Bir sektör seçerek örnek süreci görün. Etkinleştirmeden önce kapsamı ve kurulumu teyit ederiz.",
    "Veri koruma görüşmesi için sorularınızı seçin. Bu liste uyum belgesi değildir.",
    "Veriler nerede saklanır ve işlenir?",
    "Kim erişebilir ve işlemleri onaylayabilir?",
    "Veriler ne kadar süre saklanır ve nasıl silinir?",
    "Hangi sağlayıcılar ve şartlar geçerli?",
    "Onay ve iptal nasıl kaydedilir?",
    "İnsan incelemesi gerektiğinde ne olur?",
    "E-posta hazırla",
    "Örnek süreç",
    "Önerilen ürünler",
    "Çalışma alanını aç",
    "Seçimler sayfadan ayrılana kadar geçerlidir.",
  ],
  ar: [
    "اختر المنتجات لطلب عرض سعر أو سجّل الدخول إلى مساحة عملك.",
    "اختر قطاعًا لاستكشاف مثال. نؤكد التوفر والإعداد قبل التفعيل.",
    "اختر أسئلة لمناقشة حماية البيانات. هذه القائمة ليست شهادة امتثال.",
    "أين تُخزّن البيانات وتُعالج؟",
    "من يطّلع على السجلات ويعتمد الإجراءات؟",
    "ما مدة الاحتفاظ بالبيانات وكيف تُحذف؟",
    "ما الجهات والشروط ذات الصلة؟",
    "كيف تُسجّل الموافقة وسحبها؟",
    "متى يتدخل أحد أعضاء الفريق للمراجعة؟",
    "إعداد استفسار",
    "مثال لسير العمل",
    "المنتجات المقترحة",
    "افتح مساحة العمل",
    "تبقى الاختيارات حتى مغادرة الصفحة.",
  ],
};
const examples = {
  en: [
    [
      "A client asks for an appointment",
      "Reception checks the diary",
      "The client confirms the time",
    ],
    [
      "A customer describes a repair",
      "The team reviews the scope",
      "The customer approves a quote",
    ],
    [
      "A patient requests a document",
      "Staff check identity and access",
      "Staff agree a secure delivery method",
    ],
    [
      "A guest requests a table",
      "The venue checks capacity",
      "The host confirms the reservation",
    ],
    [
      "A buyer asks to view a property",
      "An agent checks availability",
      "Both parties confirm a visit",
    ],
    [
      "A shopper asks about an item",
      "The shop checks local stock",
      "Staff agree collection details",
    ],
  ],
  de: [
    [
      "Termin anfragen",
      "Empfang prüft den Kalender",
      "Kunde bestätigt die Uhrzeit",
    ],
    [
      "Reparatur beschreiben",
      "Team prüft den Aufwand",
      "Kunde nimmt das Angebot an",
    ],
    [
      "Dokument anfordern",
      "Personal prüft Identität und Rechte",
      "Sichere Übergabe vereinbaren",
    ],
    [
      "Tisch anfragen",
      "Restaurant prüft freie Plätze",
      "Gastgeber bestätigt die Reservierung",
    ],
    [
      "Besichtigung anfragen",
      "Makler prüft Termine",
      "Beide Seiten bestätigen den Termin",
    ],
    ["Artikel anfragen", "Filiale prüft den Bestand", "Abholung vereinbaren"],
  ],
  fr: [
    [
      "Demande de rendez-vous",
      "L’accueil vérifie l’agenda",
      "Le client confirme l’heure",
    ],
    [
      "Le client décrit une réparation",
      "L’équipe évalue les travaux",
      "Le client valide le devis",
    ],
    [
      "Demande de document",
      "Le personnel vérifie l’identité et les droits",
      "Choix d’un mode de remise sécurisé",
    ],
    [
      "Demande de table",
      "Le restaurant vérifie les places",
      "L’hôte confirme la réservation",
    ],
    [
      "Demande de visite",
      "L’agent consulte les disponibilités",
      "Les deux parties confirment",
    ],
    [
      "Demande de produit",
      "Le magasin vérifie le stock",
      "Le client convient du retrait",
    ],
  ],
  tr: [
    [
      "Müşteri randevu ister",
      "Resepsiyon takvimi kontrol eder",
      "Müşteri saati onaylar",
    ],
    [
      "Müşteri onarımı tarif eder",
      "Ekip işi değerlendirir",
      "Müşteri teklifi onaylar",
    ],
    [
      "Hasta belge ister",
      "Personel kimliği ve yetkiyi kontrol eder",
      "Güvenli teslim yöntemi seçilir",
    ],
    [
      "Misafir masa ister",
      "Restoran kapasiteyi kontrol eder",
      "Görevli rezervasyonu onaylar",
    ],
    [
      "Alıcı evi görmek ister",
      "Danışman takvimi kontrol eder",
      "Taraflar ziyareti onaylar",
    ],
    [
      "Müşteri ürünü sorar",
      "Mağaza stokları kontrol eder",
      "Teslim zamanı kararlaştırılır",
    ],
  ],
  ar: [
    ["طلب موعد", "يراجع الاستقبال المواعيد المتاحة", "يؤكد العميل الوقت"],
    [
      "يصف العميل الإصلاح المطلوب",
      "يراجع الفريق نطاق العمل",
      "يوافق العميل على السعر",
    ],
    [
      "يطلب المريض وثيقة",
      "يتحقق الموظف من الهوية والصلاحية",
      "يُتفق على طريقة تسليم آمنة",
    ],
    ["يطلب الضيف طاولة", "يتحقق المطعم من السعة", "يؤكد المضيف الحجز"],
    [
      "يطلب المشتري معاينة العقار",
      "يتحقق الوكيل من المواعيد",
      "يؤكد الطرفان الزيارة",
    ],
    [
      "يسأل العميل عن منتج",
      "يتحقق المتجر من المخزون",
      "يُتفق على تفاصيل الاستلام",
    ],
  ],
};
const combinations = [
  ["Connect", "Growth"],
  ["Connect", "Accounts"],
  ["Connect", "One"],
  ["Connect", "One"],
  ["Growth", "Connect"],
  ["Buzz", "Connect"],
];
function Trust() {
  const { lang } = usePromo();
  const words = guideText[lang];
  const [selection, set] = useState<number[]>([]);
  const subject = publicLabels[lang][3];
  return (
    <div className="oq-trust">
      {words.slice(3, 9).map((question, i) => {
        const chosen = selection.includes(i);
        return (
          <button
            type="button"
            key={i}
            aria-pressed={chosen}
            onClick={() =>
              set(chosen ? selection.filter((v) => v !== i) : [...selection, i])
            }
          >
            <span>{chosen ? <Check size={18} aria-hidden /> : i + 1}</span>
            {question}
          </button>
        );
      })}
      <p>{words[13]}</p>
      {selection.length > 0 && (
        <a
          className="oq-next"
          href={
            "mailto:hello@itechlounge.co.uk?subject=" +
            encodeURIComponent("OmniQora · " + subject) +
            "&body=" +
            encodeURIComponent(selection.map((n) => words[n + 3]).join("\r\n"))
          }
        >
          {words[9]} ({selection.length})<ArrowRight size={17} />
        </a>
      )}
    </div>
  );
}
export function Guide({
  page,
}: {
  page:
    "/features" | "/platform" | "/pricing" | "/workflow-packs" | "/compliance";
}) {
  const { lang, dir, c } = usePromo();
  const [sector, change] = useState(0);
  const labels = publicLabels[lang];
  const words = guideText[lang];
  const pricing = page === "/pricing",
    trust = page === "/compliance",
    industry = page === "/workflow-packs",
    connect = page === "/platform";
  const title = pricing
    ? pricingContent[lang].nav
    : trust
      ? labels[3]
      : industry
        ? labels[2]
        : connect
          ? "OmniQora Connect"
          : labels[1];
  const visible = products.filter((p) =>
    industry
      ? combinations[sector].includes(p.labels.en)
      : !connect || p.labels.en === "Connect",
  );
  return (
    <div
      dir={dir}
      className="oq-atlas dark oq-public min-h-screen bg-background text-foreground"
    >
      <MarketingNav active={page} />
      <ShortlistProvider>
        <main className="oq-guide" id="workflows" tabIndex={-1}>
          <div className="oq-guide-intro">
            <p className="oq-kicker">OmniQora</p>
            <h1>{title}</h1>
            {!pricing && <p>{words[trust ? 2 : industry ? 1 : 0]}</p>}
            {connect && (
              <a className="oq-next" href="/#screens">
                {labels[4]}
                <ArrowRight size={17} />
              </a>
            )}
          </div>
          {trust ? (
            <Trust />
          ) : pricing ? (
            <PricingSection lang={lang} />
          ) : (
            <>
              {industry && (
                <div className="oq-sectors">
                  <div role="group" aria-label={title}>
                    {c.packs.items.map((item, i) => (
                      <button
                        type="button"
                        key={i}
                        aria-pressed={sector === i}
                        onClick={() => change(i)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                  <div aria-live="polite">
                    <p className="oq-kicker">{words[10]}</p>
                    <h2>{c.packs.items[sector].name}</h2>
                    <ol key={sector}>
                      {examples[lang][sector].map((line, i) => (
                        <li key={line}>
                          <span>0{i + 1}</span>
                          {line}
                        </li>
                      ))}
                    </ol>
                    <a
                      href={
                        "mailto:hello@itechlounge.co.uk?subject=" +
                        encodeURIComponent(
                          "OmniQora · " + c.packs.items[sector].name,
                        ) +
                        "&body=" +
                        encodeURIComponent(examples[lang][sector].join("\r\n"))
                      }
                    >
                      {words[9]} <ArrowRight size={16} aria-hidden />
                    </a>
                  </div>
                  <h2>{words[11]}</h2>
                </div>
              )}
              <div className="oq-catalog">
                {visible.map((p) => (
                  <article
                    key={p.path}
                    tabIndex={-1}
                    id={"product-" + p.labels.en.toLowerCase()}
                  >
                    <div>
                      <h2>{p.labels[lang]}</h2>
                      <p>{p.description[lang]}</p>
                    </div>
                    <ol>
                      {p.steps[lang].map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <div>
                      <a href={p.path}>
                        {words[12]} <ArrowRight size={16} aria-hidden />
                      </a>
                      <small>{workflowCopy[lang][2]}</small>
                      <SaveProduct path={p.path} lang={lang} />
                    </div>
                  </article>
                ))}
              </div>
              <a className="oq-next" href="/pricing">
                {pricingContent[lang].nav} <ArrowRight size={17} />
              </a>
            </>
          )}
          {!trust && (
            <Comparison lang={lang} pricingPath={pricing ? "" : "/pricing"} />
          )}
        </main>
      </ShortlistProvider>
      <MarketingFooter />
    </div>
  );
}
