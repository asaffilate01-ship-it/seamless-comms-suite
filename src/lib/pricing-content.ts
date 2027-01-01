import type { PromoLang } from "./promo-content";
import type { AddonKey, PlanKey } from "./pricing-data";

export type PricingCopy = {
  nav: string;
  title: string;
  sub: string;
  perMonth: string;
  users: string;
  channels: string;
  unlimited: string;
  custom: string;
  most: string;
  quote: string;
  reset: string;
  selection: string;
  choose: string;
  cta: string;
  ctaEnterprise: string;
  plans: Record<PlanKey, { name: string; fit: string; features: string[] }>;
  addonsTitle: string;
  addonsSub: string;
  addons: Record<AddonKey, { name: string; desc: string }>;
  fromLabel: string;
  onRequest: string;
  rulesTitle: string;
  rules: string[];
  note: string;
};

const de: PricingCopy = {
  nav: "Preise",
  title: "Tarife für Ihr Team",
  sub: "Nutzer und Kanäle bestimmen die Tarifempfehlung. Wir bestätigen den Leistungsumfang vor der Buchung.",
  perMonth: "/ Monat",
  users: "Nutzer",
  channels: "Kanäle",
  unlimited: "individuell",
  custom: "Auf Anfrage",
  most: "Passende Größe",
  quote: "Angebot anfragen",
  reset: "Auswahl löschen",
  selection: "Ihre Auswahl",
  choose: "Tarif wählen",
  cta: "Arbeitsbereich öffnen",
  ctaEnterprise: "Vertrieb kontaktieren",
  plans: {
    starter: {
      name: "Starter",
      fit: "Inhabergeführt",
      features: ["Gemeinsamer Posteingang", "Kontakte & Fälle", "Basis-Automatisierung", "KI-Zusammenfassungen (Kontingent)"],
      },
    growth: {
      name: "Growth",
      fit: "Kleine Teams",
      features: ["Workflows & SLAs", "Web-Chat-Widget", "KI-Antwortentwürfe", "Analytics & Berichte"],
    },
    pro: {
      name: "Pro",
      fit: "Mehrere Marken & Verkäufer",
      features: ["Seller-Hub & Bestellkontext", "Rollen, Freigaben, Audit", "Zahlungs-Links (Anbieter)", "Priorisierte Warteschlangen"],
    },
    scale: {
      name: "Scale",
      fit: "Regionale Gruppen",
      features: ["Mandanten-Gruppen", "SSO & erweitertes Audit", "Verbundene Dienste und gemeinsame Kontingente", "Priority-Support"],
    },
    enterprise: {
      name: "Enterprise",
      fit: "Hohes Volumen & Einbettung",
      features: ["Eingebettete & White-Label-Nutzung", "Individuelle Verträge & AVV", "Dedizierte Kapazität", "Benannter Ansprechpartner"],
    },
  },
  addonsTitle: "Optionale Module",
  addonsSub: "Wählen Sie die Themen für Ihre Anfrage. Einige Leistungen können im Tarif enthalten sein. Die Auswahl aktiviert nichts.",
  addons: {
    webchat: { name: "Web-Chat & Widget", desc: "Website-Chat mit Auto-Antworten, Übergabe und Analytics." },
    commerce: { name: "Commerce & Seller-Hub", desc: "Katalog-Kontext, Bestellzuordnung und Verkäufer-Warteschlangen." },
    ai: { name: "KI-Paket", desc: "Zusätzliche KI-Aktionen, Wissensabruf und Auswertungen." },
    payments: { name: "Zahlungs-Aktionen", desc: "Gehostete Zahlungslinks, Abgleich und Fallverknüpfung." },
    email: { name: "Business-E-Mail", desc: "Geschäftspostfächer als Warteschlangen im selben System." },
    voice: { name: "Voice & Rückrufe", desc: "Anrufprotokolle, Rückrufaufgaben und Gesprächsnotizen." },
    partner: { name: "Partner / White-Label", desc: "Eigene Marke, Domain und Kundenverwaltung nach Vereinbarung." },
    embedded: { name: "Eingebettetes Add-on", desc: "Als bezahltes Modul in bestehende Produkte integriert." },
    onboarding: { name: "Onboarding & Migration", desc: "Datenübernahme, Workflow-Aufbau und Schulung." },
    residency: { name: "Datenresidenz & Compliance", desc: "Regionale Residenz, erweiterte Aufbewahrung und Nachweise." },
  },
  fromLabel: "ab",
  onRequest: "Auf Anfrage",
  rulesTitle: "Welche Kosten können hinzukommen?",
  rules: ["Nachrichten, Anrufe und KI können je nach Nutzung berechnet werden. Für Zahlungen und Marktplätze können Transaktionsgebühren anfallen.", "Einrichtung, Migration und Schulungen kalkulieren wir separat. Wir bestätigen enthaltene Leistungen, Freimengen und mögliche Kostengrenzen im Angebot."],
  note: "Listenpreise, exkl. USt. Regionale Verfügbarkeit von Kanälen und Zahlungsanbietern kann abweichen.",
};

const en: PricingCopy = {
  nav: "Pricing",
  title: "Choose a plan for your team",
  sub: "Enter your user and channel counts to find the smallest suitable plan. We confirm features and fees in your quote.",
  perMonth: "/ month",
  users: "users",
  channels: "channels",
  unlimited: "custom",
  custom: "Custom",
  most: "Fits your team",
  quote: "Request a quote",
  reset: "Clear selection",
  selection: "Your selection",
  choose: "Choose plan",
  cta: "Open workspace",
  ctaEnterprise: "Talk to sales",
  plans: {
    starter: { name: "Starter", fit: "Owner-led", features: ["Shared inbox", "Contacts & cases", "Basic automation", "AI summaries (allowance)"] },
    growth: { name: "Growth", fit: "Small teams", features: ["Workflows & SLAs", "Web chat widget", "AI reply drafts", "Analytics & reports"] },
    pro: { name: "Pro", fit: "Multi-brand / seller", features: ["Seller hub & order context", "Roles, approvals, audit", "Payment links", "Prioritised queues"] },
    scale: { name: "Scale", fit: "Regional groups", features: ["Tenant groups", "SSO & extended audit", "Connected services and shared allowances", "Priority support"] },
    enterprise: { name: "Enterprise", fit: "High-volume / embedded", features: ["Embedded & white-label use", "Custom contracts & DPA", "Dedicated capacity", "Named success contact"] },
  },
  addonsTitle: "Optional modules",
  addonsSub: "Select services to discuss. Your plan may already include some features, so we check for overlap before quoting. Selecting a module does not activate it.",
  addons: {
    webchat: { name: "Web chat & widget", desc: "Website chat with auto-responses, handover and analytics." },
    commerce: { name: "Commerce & seller hub", desc: "Catalogue context, order attribution and seller queues." },
    ai: { name: "AI pack", desc: "Extra AI actions, knowledge retrieval and evaluations." },
    payments: { name: "Payment actions", desc: "Hosted payment links, reconciliation and case linking." },
    email: { name: "Business email", desc: "Bring business mailboxes into governed queues." },
    voice: { name: "Voice & callbacks", desc: "Call logs, callback tasks and conversation notes." },
    partner: { name: "Partner / white-label", desc: "Your own branding, domain and client management by agreement." },
    embedded: { name: "Embedded add-on", desc: "Ships as a paid module inside existing products." },
    onboarding: { name: "Onboarding & migration", desc: "Data migration, workflow build-out and training." },
    residency: { name: "Residency & compliance", desc: "Regional residency, extended retention and evidence packs." },
  },
  fromLabel: "from",
  onRequest: "On request",
  rulesTitle: "What could cost extra?",
  rules: ["Messages, calls and AI may be charged by usage. Payment and marketplace fees may apply per transaction.", "Setup, migration and training are quoted separately. Ask us to confirm included usage, overage rates and available spending limits."],
  note: "List prices, excluding tax. Channel and payment provider availability varies by region.",
};

const tr: PricingCopy = {
  nav: "Fiyatlar",
  title: "Ekibiniz için bir plan seçin",
  sub: "Kullanıcı ve kanal sayılarına göre en küçük uygun planı bulun. Özellikleri ve ücretleri teklifte teyit ederiz.",
  perMonth: "/ ay",
  users: "kullanıcı",
  channels: "kanal",
  unlimited: "özel",
  custom: "Talebe göre",
  most: "Ekibinize uygun",
  quote: "Teklif iste",
  reset: "Seçimi temizle",
  selection: "Seçiminiz",
  choose: "Plan seç",
  cta: "Çalışma alanını aç",
  ctaEnterprise: "Satışla görüşün",
  plans: {
    starter: { name: "Starter", fit: "Tek kişilik işletme", features: ["Ortak gelen kutusu", "Kişiler ve vakalar", "Temel otomasyon", "AI özetleri (kota)"] },
    growth: { name: "Growth", fit: "Küçük ekipler", features: ["İş akışları ve SLA", "Web sohbet aracı", "AI yanıt önerileri", "Analitik ve raporlar"] },
    pro: { name: "Pro", fit: "Çok markalı / satıcı", features: ["Satıcı merkezi ve sipariş bağlamı", "Roller, onaylar, denetim", "Ödeme bağlantıları", "Öncelikli kuyruklar"] },
    scale: { name: "Scale", fit: "Bölgesel gruplar", features: ["Kiracı grupları", "SSO ve geniş denetim", "Bağlı hizmetler ve ortak kota", "Öncelikli destek"] },
    enterprise: { name: "Enterprise", fit: "Yüksek hacim / gömülü", features: ["Gömülü ve beyaz etiket kullanım", "Özel sözleşme ve DPA", "Ayrılmış kapasite", "Adlandırılmış temsilci"] },
  },
  addonsTitle: "İsteğe bağlı modüller",
  addonsSub: "Görüşmek istediğiniz hizmetleri seçin. Bazıları plana dahil olabilir. Tekliften önce bunu kontrol ederiz. Seçim hizmeti etkinleştirmez.",
  addons: {
    webchat: { name: "Web sohbet ve widget", desc: "Otomatik yanıt, devretme ve analitik ile site sohbeti." },
    commerce: { name: "Ticaret ve satıcı merkezi", desc: "Katalog bağlamı, sipariş ilişkilendirme ve satıcı kuyrukları." },
    ai: { name: "AI paketi", desc: "Ek AI işlemleri, bilgi erişimi ve değerlendirmeler." },
    payments: { name: "Ödeme işlemleri", desc: "Barındırılan ödeme bağlantıları, mutabakat ve vaka bağlantısı." },
    email: { name: "Kurumsal e-posta", desc: "Kurumsal posta kutularını yönetilen kuyruklara taşıyın." },
    voice: { name: "Sesli görüşme ve geri arama", desc: "Çağrı kayıtları, geri arama görevleri ve notlar." },
    partner: { name: "Partner / beyaz etiket", desc: "Anlaşmaya göre kendi markanız, alan adınız ve müşteri yönetiminiz." },
    embedded: { name: "Gömülü eklenti", desc: "Mevcut ürünlerin içinde ücretli modül olarak sunulur." },
    onboarding: { name: "Kurulum ve göç", desc: "Veri taşıma, iş akışı kurulumu ve eğitim." },
    residency: { name: "Veri yerleşimi ve uyum", desc: "Bölgesel yerleşim, uzatılmış saklama ve kanıt paketleri." },
  },
  fromLabel: "başlangıç",
  onRequest: "Talebe göre",
  rulesTitle: "Hangi ek ücretler olabilir?",
  rules: ["Mesajlar, aramalar ve yapay zekâ kullanıma göre ücretlendirilebilir. Ödeme ve pazar yeri ücretleri işlem başına uygulanabilir.", "Kurulum, taşıma ve eğitim ayrı fiyatlandırılır. Dahil olan kullanımı, aşım ücretlerini ve harcama sınırlarını teyit edin."],
  note: "Liste fiyatları, vergiler hariç. Kanal ve ödeme sağlayıcı kullanılabilirliği bölgeye göre değişir.",
};

const ar: PricingCopy = {
  nav: "الأسعار",
  title: "اختر خطة لفريقك",
  sub: "أدخل عدد المستخدمين والقنوات لمعرفة أصغر خطة مناسبة. نؤكد المزايا والرسوم في عرض السعر.",
  perMonth: "/ شهرياً",
  users: "مستخدمين",
  channels: "قنوات",
  unlimited: "مخصص",
  custom: "حسب الطلب",
  most: "تناسب فريقك",
  quote: "طلب عرض سعر",
  reset: "مسح الاختيار",
  selection: "اختياراتك",
  choose: "اختر الخطة",
  cta: "افتح مساحة العمل",
  ctaEnterprise: "تحدّث مع المبيعات",
  plans: {
    starter: { name: "Starter", fit: "أعمال فردية", features: ["صندوق وارد مشترك", "جهات الاتصال والحالات", "أتمتة أساسية", "ملخصات ذكاء اصطناعي (حصة)"] },
    growth: { name: "Growth", fit: "فرق صغيرة", features: ["مسارات عمل واتفاقيات خدمة", "أداة محادثة للموقع", "مسودات ردود بالذكاء الاصطناعي", "تحليلات وتقارير"] },
    pro: { name: "Pro", fit: "علامات متعددة / بائعون", features: ["مركز البائع وسياق الطلب", "الأدوار والموافقات والتدقيق", "روابط دفع مُستضافة", "طوابير ذات أولوية"] },
    scale: { name: "Scale", fit: "مجموعات إقليمية", features: ["مجموعات مستأجرين", "دخول موحّد وتدقيق موسّع", "خدمات متصلة وحصص مشتركة", "دعم بأولوية"] },
    enterprise: { name: "Enterprise", fit: "حجم كبير / مدمج", features: ["استخدام مدمج وبعلامة بيضاء", "عقود واتفاقية معالجة مخصصة", "سعة مخصصة", "مسؤول حساب معيّن"] },
  },
  addonsTitle: "وحدات اختيارية",
  addonsSub: "اختر الخدمات التي ترغب في مناقشتها. نراجع ما تتضمنه الخطة قبل التسعير لتجنب التكرار. الاختيار لا يفعّل الخدمة.",
  addons: {
    webchat: { name: "محادثة الموقع", desc: "محادثة على موقعك مع ردود تلقائية وتحويل وتحليلات." },
    commerce: { name: "التجارة ومركز البائع", desc: "سياق الكتالوج وربط الطلبات وطوابير البائعين." },
    ai: { name: "حزمة الذكاء الاصطناعي", desc: "عمليات إضافية واسترجاع معرفة وتقييمات." },
    payments: { name: "إجراءات الدفع", desc: "روابط دفع مُستضافة وتسوية وربط بالحالة." },
    email: { name: "البريد المؤسسي", desc: "إدارة صناديق البريد المؤسسية داخل النظام." },
    voice: { name: "المكالمات وإعادة الاتصال", desc: "سجلات المكالمات ومهام إعادة الاتصال والملاحظات." },
    partner: { name: "شريك / علامة بيضاء", desc: "علامتك ونطاقك وإدارة عملائك حسب الاتفاق." },
    embedded: { name: "إضافة مدمجة", desc: "تُقدَّم كوحدة مدفوعة داخل منتجات قائمة." },
    onboarding: { name: "التهيئة والترحيل", desc: "ترحيل البيانات وبناء المسارات والتدريب." },
    residency: { name: "موقع البيانات والامتثال", desc: "موقع إقليمي واحتفاظ ممتد وحِزم أدلة." },
  },
  fromLabel: "من",
  onRequest: "حسب الطلب",
  rulesTitle: "ما التكاليف الإضافية المحتملة؟",
  rules: ["قد تُحسب الرسائل والمكالمات والذكاء الاصطناعي حسب الاستخدام. وقد تُطبق رسوم على كل معاملة دفع أو بيع في الأسواق.", "يُسعّر الإعداد ونقل البيانات والتدريب بشكل منفصل. اطلب تأكيد الاستخدام المشمول ورسوم التجاوز وحدود الإنفاق المتاحة."],
  note: "أسعار قائمة بدون ضرائب. يختلف توفّر القنوات ومزوّدي الدفع حسب المنطقة.",
};

const fr: PricingCopy = {
  nav: "Tarifs",
  title: "Choisissez un forfait pour votre équipe",
  sub: "Indiquez le nombre d’utilisateurs et de canaux pour trouver le plus petit forfait adapté. Le devis précise les fonctions et les frais.",
  perMonth: "/ mois",
  users: "utilisateurs",
  channels: "canaux",
  unlimited: "sur mesure",
  custom: "Sur demande",
  most: "Taille adaptée",
  quote: "Demander un devis",
  reset: "Effacer la sélection",
  selection: "Votre sélection",
  choose: "Choisir ce forfait",
  cta: "Ouvrir mon espace",
  ctaEnterprise: "Contacter le service commercial",
  plans: {
    starter: { name: "Starter", fit: "Indépendants", features: ["Boîte partagée", "Contacts et dossiers", "Automatisations de base", "Résumés IA (quota)"] },
    growth: { name: "Growth", fit: "Petites équipes", features: ["Processus et SLA", "Widget de chat web", "Brouillons de réponse IA", "Analyses et rapports"] },
    pro: { name: "Pro", fit: "Multi-marques / vendeurs", features: ["Hub vendeur et contexte commandes", "Rôles, validations, audit", "Liens de paiement", "Files prioritaires"] },
    scale: { name: "Scale", fit: "Groupes régionaux", features: ["Groupes de locataires", "SSO et audit avancé", "Services connectés et quotas partagés", "Support prioritaire"] },
    enterprise: { name: "Enterprise", fit: "Gros volumes / intégré", features: ["Usage intégré et marque blanche", "Contrats et DPA sur mesure", "Capacité dédiée", "Interlocuteur dédié"] },
  },
  addonsTitle: "Modules en option",
  addonsSub: "Sélectionnez les services à étudier. Nous vérifions les fonctions déjà incluses avant le devis. La sélection n’active aucun service.",
  addons: {
    webchat: { name: "Chat web et widget", desc: "Chat sur votre site avec réponses automatiques, transfert et analyses." },
    commerce: { name: "Commerce et hub vendeur", desc: "Contexte catalogue, liaison des commandes, files vendeurs." },
    ai: { name: "Pack IA", desc: "Actions IA supplémentaires, recherche documentaire et évaluation." },
    payments: { name: "Actions de paiement", desc: "Liens de paiement hébergés, rapprochement et lien au dossier." },
    email: { name: "E-mail professionnel", desc: "Boîtes métier dans des files gérées." },
    voice: { name: "Voix et rappels", desc: "Journaux d'appels, tâches de rappel et notes." },
    partner: { name: "Partenaire / marque blanche", desc: "Votre marque, domaine et gestion des clients selon accord." },
    embedded: { name: "Module intégré", desc: "Livré comme module payant dans des produits existants." },
    onboarding: { name: "Mise en place et migration", desc: "Reprise des données, création des processus et formation." },
    residency: { name: "Résidence et conformité", desc: "Résidence régionale, conservation prolongée, dossiers de preuve." },
  },
  fromLabel: "à partir de",
  onRequest: "Sur demande",
  rulesTitle: "Quels frais peuvent s’ajouter ?",
  rules: ["Les messages, appels et fonctions d’IA peuvent être facturés à l’usage. Des frais de paiement ou de place de marché peuvent s’appliquer par transaction.", "Installation, migration et formation sont chiffrées séparément. Demandez les volumes inclus, le tarif des dépassements et les plafonds disponibles."],
  note: "Prix hors taxes. La disponibilité des canaux et des prestataires de paiement varie selon la région.",
};

export const pricingContent: Record<PromoLang, PricingCopy> = { de, en, tr, ar, fr };
