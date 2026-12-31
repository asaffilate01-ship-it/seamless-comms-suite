import type { PromoLang } from "./promo-content";

export type LegalDoc = {
  title: string;
  subtitle: string;
  sections: { h: string; body: string }[];
  note: string;
};

export type LegalPack = {
  imprint: LegalDoc;
  privacy: LegalDoc;
  terms: LegalDoc;
  cookiesInactive: string;
  yourSelection: string;
  noSelection: string;
  withdraw: string;
};


const de: LegalPack = {
  imprint: {
    title: "Impressum",
    subtitle: "OmniQora Connect",
    sections: [
      {
        h: "Anbieter",
        body: "OmniQora wird ausschließlich von ItechLounge Ltd (UK) betrieben."
      },
      {
        h: "Kontakt",
        body: "hello@itechlounge.co.uk"
      }
    ],
    note: "ItechLounge Ltd (UK)"
  },
  privacy: {
    title: "Datenschutzerklärung",
    subtitle: "OmniQora Connect · WhatsApp",
    sections: [
      {
        h: "Anbieter",
        body: "ItechLounge Ltd (UK) betreibt OmniQora Connect und ist für eigene Konten, Support und Sicherheit verantwortlich. Bei Kundenanfragen handeln wir im Auftrag des angeschriebenen Unternehmens. Dieses entscheidet über die Verwendung der Bestelldaten."
      },
      {
        h: "Nachrichten und Bestellungen",
        body: "Über WhatsApp (Meta) erhalten wir Kennung, Profilname, Nachrichten, Zeitstempel und Zustellstatus. Wir nutzen sie für Antworten, Warenkorb, Übergabe an Mitarbeiter und Bestellstatus. Bei MealDeck ist 313 Brands Ltd der Händler. Zahlungen erfolgen über Stripe. Bitte keine Kartendaten im Chat senden."
      },
      {
        h: "Zwecke und Rechtsgrundlagen",
        body: "Wir verarbeiten erforderliche Angaben zur Vertragserfüllung, für Sicherheit und Missbrauchsschutz im berechtigten Interesse sowie zur Erfüllung gesetzlicher Pflichten. Werbung und optionale Cookies setzen Ihre Einwilligung voraus. Sie können sie jederzeit widerrufen."
      },
      {
        h: "Empfänger und Dauer",
        body: "Berechtigte Mitarbeiter sowie Hosting-, Nachrichten- und Zahlungsdienste erhalten die erforderlichen Daten. Fragen zu Auslandsübermittlungen und Garantien richten Sie an uns. Wir speichern Daten für Bearbeitung, Nachfragen und gesetzliche Fristen und löschen oder anonymisieren sie danach nach den Weisungen des Verantwortlichen."
      },
      {
        h: "Ihre Rechte",
        body: "Für Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch oder Übertragung schreiben Sie uns mit dem Namen des Unternehmens und dem ungefähren Datum. Beschwerden sind beim ICO oder der zuständigen Aufsichtsbehörde möglich."
      }
    ],
    note: "Datenschutz und Löschung · hello@itechlounge.co.uk"
  },
  terms: {
    title: "Allgemeine Geschäftsbedingungen",
    subtitle: "Für Unternehmenskunden (B2B).",
    sections: [
      { h: "1. Geltungsbereich", body: "Diese Bedingungen gelten für alle Verträge zwischen ItechLounge Ltd (OmniQora) und Unternehmen im Sinne des § 14 BGB über die Nutzung der OmniQora-Plattform (SaaS), der eingebetteten Add-on-Variante und der Partner-Edition." },
      { h: "2. Leistungsgegenstand", body: "OmniQora stellt eine mandantenfähige Software zur Steuerung von Kundenkommunikation über mehrere Kanäle bereit, inklusive Postfach, Fällen, Workflows, KI-Unterstützung mit menschlicher Freigabe, Rollen und Audit-Protokollen." },
      { h: "3. Vertragsschluss und Testphase", body: "Der Vertrag kommt mit Freischaltung des Arbeitsbereichs zustande. Testphasen enden automatisch und gehen nur nach ausdrücklicher Bestellung in ein kostenpflichtiges Abonnement über." },
      { h: "4. Preise und Zahlung", body: "Es gilt die zum Bestellzeitpunkt gültige Preisliste, monatlich oder jährlich im Voraus. Nutzungsabhängige Bestandteile werden nachschüssig abgerechnet. Alle Preise netto zzgl. USt." },
      { h: "5. Pflichten des Kunden", body: "Der Kunde verantwortet Inhalte, Einwilligungen der Endkunden, die Einhaltung der Richtlinien der genutzten Kanäle sowie die Verwaltung seiner Nutzer und Rollen. Zugangsdaten sind vertraulich zu behandeln." },
      { h: "6. Verfügbarkeit", body: "Zielverfügbarkeit 99,5 % im Monatsmittel, ausgenommen angekündigte Wartungsfenster und Störungen bei Drittanbietern." },
      { h: "7. Auftragsverarbeitung", body: "Ergänzend gilt der Auftragsverarbeitungsvertrag nach Art. 28 DSGVO, der Bestandteil dieses Vertrags ist." },
      { h: "8. Laufzeit und Kündigung", body: "Monatsabonnements sind zum Monatsende kündbar, Jahresabonnements mit 30 Tagen Frist zum Laufzeitende. Nach Vertragsende werden Daten auf Wunsch exportiert und anschließend fristgerecht gelöscht." },
      { h: "9. Haftung", body: "Haftung unbeschränkt bei Vorsatz, grober Fahrlässigkeit, Personenschäden und nach Produkthaftungsgesetz; im Übrigen beschränkt auf den typischen vorhersehbaren Schaden, höchstens die in zwölf Monaten gezahlten Entgelte." },
      { h: "10. Schlussbestimmungen", body: "Für Kunden mit Sitz in Deutschland gilt deutsches Recht, Gerichtsstand Berlin; für Kunden mit Sitz im Vereinigten Königreich englisches Recht, Gerichtsstand London. Änderungen werden mindestens 30 Tage vorher mitgeteilt." },
    ],
    note: "Hinweis: Vorlage — vor dem Livegang juristisch prüfen lassen.",
  },
  cookiesInactive: "Derzeit nicht aktiv – wird erst nach Einwilligung geladen.",
  yourSelection: "Ihre Auswahl",
  noSelection: "Es liegt noch keine Auswahl vor.",
  withdraw: "Einwilligung widerrufen",
};

const en: LegalPack = {
  imprint: {
    title: "Legal notice",
    subtitle: "OmniQora Connect",
    sections: [
      {
        h: "Operator",
        body: "ItechLounge Ltd (UK) is the sole operator of OmniQora."
      },
      {
        h: "Contact",
        body: "hello@itechlounge.co.uk"
      }
    ],
    note: "ItechLounge Ltd (UK)"
  },
  privacy: {
    title: "Privacy policy",
    subtitle: "OmniQora Connect · WhatsApp",
    sections: [
      {
        h: "Operator",
        body: "ItechLounge Ltd (UK) operates OmniQora Connect. We control how we handle our own account, support and security records. When you message a business, it controls its customer records and we process messages on its instructions. For MealDeck orders the merchant is 313 Brands Ltd, trading as MealDeck."
      },
      {
        h: "WhatsApp conversations and orders",
        body: "When you contact a connected business, WhatsApp (Meta) supplies your sender identifier, profile name if available, message content, timestamps and delivery status. We use these to reply, maintain your basket, route questions to staff and report order progress. A checkout link takes you to secure payment. Stripe processes payment details and returns payment references and status. Please never send card details in chat."
      },
      {
        h: "Why we use data",
        body: "We use account and contact details to provide contracted services, meet legal obligations and protect the service against misuse under our legitimate interests. Without the necessary order details the business may be unable to fulfil a request. Essential storage keeps sessions and language preferences working. You can withdraw consent for optional cookies or marketing at any time."
      },
      {
        h: "Who receives data and how long we keep it",
        body: "Authorised staff and the hosting, messaging and payment providers involved in your request receive the information they need. Contact us for information about international transfers and applicable safeguards. We keep records for the time needed to handle requests, resolve disputes and meet legal retention duties. For business customers we follow their retention instructions, then delete or anonymise records unless the law requires us to keep them."
      },
      {
        h: "Your choices and rights",
        body: "To request access, correction, deletion, restriction or portability, or to object, contact the business or email us with the business name and approximate date. We may need to verify your identity and refer an order request to the merchant. You can complain to the UK Information Commissioner’s Office (ico.org.uk) or your local data protection authority."
      }
    ],
    note: "Privacy and deletion requests · hello@itechlounge.co.uk"
  },
  terms: {
    title: "Terms of service",
    subtitle: "For business customers (B2B).",
    sections: [
      { h: "1. Scope", body: "These terms apply to all contracts between ItechLounge Ltd (OmniQora) and business customers (§ 14 BGB) for the OmniQora platform (SaaS), the embedded add-on and the partner edition." },
      { h: "2. Services", body: "OmniQora provides multi-tenant software to run customer communication across multiple channels, including inbox, cases, workflows, AI assistance with human approval, roles and audit logs." },
      { h: "3. Formation and trials", body: "The contract is concluded when the workspace is activated. Trials end automatically and only convert to a paid subscription upon an explicit order." },
      { h: "4. Prices and payment", body: "The price list valid at the time of order applies, billed monthly or annually in advance. Usage-based components are billed in arrears. All prices are net plus VAT." },
      { h: "5. Customer obligations", body: "The customer is responsible for content, end-customer consent, compliance with the policies of the channels used and the management of its users and roles. Credentials must be kept confidential." },
      { h: "6. Availability", body: "Target availability is 99.5% monthly average, excluding announced maintenance windows and third-party incidents." },
      { h: "7. Data processing", body: "The Art. 28 GDPR data processing agreement applies in addition and forms part of this contract." },
      { h: "8. Term and termination", body: "Monthly subscriptions may be cancelled at the end of the month, annual subscriptions with 30 days' notice to the end of the term. On termination data is exported on request and then deleted within the agreed period." },
      { h: "9. Liability", body: "Unlimited liability for intent, gross negligence, personal injury and under product liability law; otherwise limited to typical foreseeable damage, capped at the fees paid in the preceding twelve months." },
      { h: "10. Final provisions", body: "German law and the courts of Berlin apply to customers based in Germany; English law and the courts of London apply to customers based in the United Kingdom. Changes are announced at least 30 days in advance." },
    ],
    note: "Note: template — have counsel review before going live.",
  },
  cookiesInactive: "Not active yet – loaded only after consent.",
  yourSelection: "Your selection",
  noSelection: "No selection stored yet.",
  withdraw: "Withdraw consent",
};

const tr: LegalPack = {
  imprint: {
    title: "Künye",
    subtitle: "OmniQora Connect",
    sections: [
      {
        h: "İşletmeci",
        body: "OmniQora yalnızca ItechLounge Ltd (UK) tarafından işletilir."
      },
      {
        h: "İletişim",
        body: "hello@itechlounge.co.uk"
      }
    ],
    note: "ItechLounge Ltd (UK)"
  },
  privacy: {
    title: "Gizlilik politikası",
    subtitle: "OmniQora Connect · WhatsApp",
    sections: [
      {
        h: "İşletmeci",
        body: "ItechLounge Ltd (UK), OmniQora Connect hizmetini işletir ve kendi hesap, destek ve güvenlik kayıtlarından sorumludur. Müşteri mesajlarını, verilerden sorumlu olan ilgili işletmenin talimatıyla işleriz."
      },
      {
        h: "Mesajlar ve siparişler",
        body: "WhatsApp (Meta) üzerinden gelen kimlik, profil adı, mesaj, zaman ve teslim durumunu yanıt, sepet, personele yönlendirme ve sipariş takibi için kullanırız. MealDeck satıcısı 313 Brands Ltd şirketidir. Ödemeleri Stripe işler. Sohbette kart bilgisi göndermeyin."
      },
      {
        h: "Amaç ve hukuki dayanak",
        body: "Sözleşme, yasal yükümlülükler ve güvenliğe ilişkin meşru menfaatlerimiz için gerekli bilgileri işleriz. Pazarlama ve isteğe bağlı çerezler için onayınızı istediğiniz an geri alabilirsiniz."
      },
      {
        h: "Alıcılar ve saklama",
        body: "Yetkili ekipler ve barındırma, mesajlaşma ve ödeme sağlayıcıları gerekli bilgileri alır. Uluslararası aktarım güvenceleri için bize ulaşın. Talepler, uyuşmazlıklar ve yasal süreler sona erince işletmenin talimatıyla kayıtları siler veya anonimleştiririz."
      },
      {
        h: "Haklarınız",
        body: "Erişim, düzeltme, silme, kısıtlama, itiraz ve taşıma için işletme adı ve yaklaşık tarihi e-postayla iletin. ICO veya yerel denetim makamına şikâyette bulunabilirsiniz."
      }
    ],
    note: "Gizlilik ve silme talepleri · hello@itechlounge.co.uk"
  },
  terms: {
    title: "Kullanım koşulları",
    subtitle: "Kurumsal müşteriler için (B2B).",
    sections: [
      { h: "1. Kapsam", body: "Bu koşullar, ItechLounge Ltd (OmniQora) ile kurumsal müşteriler arasındaki OmniQora platformu (SaaS), gömülü eklenti ve iş ortağı sürümü kullanımına ilişkin tüm sözleşmeler için geçerlidir." },
      { h: "2. Hizmetin konusu", body: "OmniQora; gelen kutusu, vakalar, iş akışları, insan onaylı yapay zekâ desteği, roller ve denetim kayıtlarını içeren çok kiracılı bir çok kanallı müşteri iletişimi yazılımı sunar." },
      { h: "3. Sözleşmenin kurulması ve deneme", body: "Sözleşme, çalışma alanının etkinleştirilmesiyle kurulur. Deneme süreleri otomatik sona erer ve yalnızca açık sipariş üzerine ücretli aboneliğe dönüşür." },
      { h: "4. Fiyatlar ve ödeme", body: "Sipariş anında geçerli fiyat listesi uygulanır; aylık veya yıllık peşin faturalanır. Kullanıma bağlı bileşenler dönem sonunda faturalanır. Tüm fiyatlar KDV hariçtir." },
      { h: "5. Müşterinin yükümlülükleri", body: "İçerik, son müşteri rızaları, kullanılan kanalların politikalarına uyum ve kendi kullanıcı/rol yönetimi müşterinin sorumluluğundadır. Erişim bilgileri gizli tutulmalıdır." },
      { h: "6. Erişilebilirlik", body: "Aylık ortalama %99,5 hedef erişilebilirlik; duyurulan bakım pencereleri ve üçüncü taraf kesintileri hariçtir." },
      { h: "7. Veri işleme", body: "Md. 28 GDPR uyarınca veri işleme sözleşmesi ek olarak geçerlidir ve bu sözleşmenin parçasıdır." },
      { h: "8. Süre ve fesih", body: "Aylık abonelikler ay sonunda, yıllık abonelikler dönem sonuna 30 gün kala feshedilebilir. Sözleşme sonunda veriler talep üzerine dışa aktarılır ve ardından süresinde silinir." },
      { h: "9. Sorumluluk", body: "Kast, ağır ihmal, bedensel zararlar ve ürün sorumluluğu hukuku kapsamında sınırsız sorumluluk; bunun dışında öngörülebilir tipik zararla ve son on iki ayda ödenen ücretlerle sınırlıdır." },
      { h: "10. Son hükümler", body: "Almanya'da yerleşik müşteriler için Alman hukuku ve Berlin mahkemeleri; Birleşik Krallık'ta yerleşik müşteriler için İngiliz hukuku ve Londra mahkemeleri geçerlidir. Değişiklikler en az 30 gün önce bildirilir." },
    ],
    note: "Not: Şablondur — yayına almadan önce hukuki inceleme yaptırın.",
  },
  cookiesInactive: "Şu anda etkin değil – yalnızca rızadan sonra yüklenir.",
  yourSelection: "Seçiminiz",
  noSelection: "Henüz bir seçim kaydedilmedi.",
  withdraw: "Rızayı geri al",
};

const ar: LegalPack = {
  imprint: {
    title: "بيانات الناشر",
    subtitle: "OmniQora Connect",
    sections: [
      {
        h: "المشغل",
        body: "تتولى ItechLounge Ltd (UK) وحدها تشغيل OmniQora."
      },
      {
        h: "التواصل",
        body: "hello@itechlounge.co.uk"
      }
    ],
    note: "ItechLounge Ltd (UK)"
  },
  privacy: {
    title: "سياسة الخصوصية",
    subtitle: "OmniQora Connect · WhatsApp",
    sections: [
      {
        h: "المشغل",
        body: "تشغّل ItechLounge Ltd (UK) خدمة OmniQora Connect وتتحكم في سجلات الحساب والدعم والأمن الخاصة بها. نعالج رسائلك وفق تعليمات المنشأة التي تراسلها وهي المسؤولة عن بيانات عملائها."
      },
      {
        h: "الرسائل والطلبات",
        body: "نتلقى من WhatsApp (Meta) معرّف المرسل واسم الملف إن توفر ونص الرسالة ووقتها وحالة التسليم للرد وإدارة السلة وتحويل الطلب للموظفين ومتابعته. بائع MealDeck هو 313 Brands Ltd وتعالج Stripe المدفوعات. لا ترسل بيانات البطاقة في المحادثة."
      },
      {
        h: "الأغراض والأسس",
        body: "نعالج البيانات الضرورية لتنفيذ العقود والالتزامات القانونية ولمصلحتنا المشروعة في حماية الخدمة. يمكنك سحب موافقتك على التسويق وملفات الارتباط الاختيارية في أي وقت."
      },
      {
        h: "المستلمون ومدة الحفظ",
        body: "تتاح البيانات اللازمة للموظفين المخولين ومقدمي الاستضافة والمراسلة والدفع. تواصل معنا لمعرفة ضمانات النقل الدولي. نحذف البيانات أو نزيل هويتها بعد معالجة الطلبات وتسوية النزاعات وانتهاء المدد القانونية حسب تعليمات المنشأة."
      },
      {
        h: "حقوقك",
        body: "لطلب الاطلاع أو التصحيح أو الحذف أو التقييد أو النقل أو الاعتراض راسلنا باسم المنشأة والتاريخ التقريبي. يمكنك تقديم شكوى إلى ICO أو الهيئة المحلية المختصة."
      }
    ],
    note: "الخصوصية وطلبات الحذف · hello@itechlounge.co.uk"
  },
  terms: {
    title: "الشروط والأحكام",
    subtitle: "لعملاء الشركات (B2B).",
    sections: [
      { h: "1. النطاق", body: "تسري هذه الشروط على جميع العقود بين ItechLounge Ltd (OmniQora) وعملاء الشركات بشأن استخدام منصة OmniQora (SaaS) والإضافة المدمجة وإصدار الشركاء." },
      { h: "2. موضوع الخدمة", body: "توفّر OmniQora برمجية متعددة المستأجرين لإدارة تواصل العملاء عبر قنوات متعددة، تشمل صندوق الوارد والحالات وسير العمل ودعم الذكاء الاصطناعي بموافقة بشرية والأدوار وسجلات التدقيق." },
      { h: "3. إبرام العقد والتجربة", body: "يُبرم العقد عند تفعيل مساحة العمل. تنتهي الفترات التجريبية تلقائياً ولا تتحول إلى اشتراك مدفوع إلا بطلب صريح." },
      { h: "4. الأسعار والدفع", body: "تُطبق قائمة الأسعار السارية وقت الطلب، وتُفوتر شهرياً أو سنوياً مقدماً. تُفوتر المكونات المرتبطة بالاستخدام لاحقاً. جميع الأسعار صافية بدون ضريبة." },
      { h: "5. التزامات العميل", body: "يتحمل العميل مسؤولية المحتوى وموافقات عملائه والامتثال لسياسات القنوات المستخدمة وإدارة مستخدميه وأدواره. يجب الحفاظ على سرية بيانات الدخول." },
      { h: "6. التوافرية", body: "التوافرية المستهدفة 99.5% كمتوسط شهري، باستثناء نوافذ الصيانة المعلنة وأعطال أطراف ثالثة." },
      { h: "7. معالجة البيانات", body: "تسري إضافةً إلى ذلك اتفاقية معالجة البيانات وفق المادة 28، وتُعد جزءاً من هذا العقد." },
      { h: "8. المدة والإنهاء", body: "يمكن إنهاء الاشتراكات الشهرية في نهاية الشهر، والسنوية بإشعار 30 يوماً قبل نهاية المدة. عند الإنهاء تُصدَّر البيانات عند الطلب ثم تُحذف في المواعيد المتفق عليها." },
      { h: "9. المسؤولية", body: "مسؤولية غير محدودة في حالات العمد والإهمال الجسيم والأضرار الجسدية ووفق قانون مسؤولية المنتج؛ وفيما عدا ذلك تقتصر على الضرر المتوقع المعتاد وبحد أقصى الرسوم المدفوعة خلال اثني عشر شهراً." },
      { h: "10. أحكام ختامية", body: "يسري القانون الألماني ومحاكم برلين على العملاء في ألمانيا، والقانون الإنجليزي ومحاكم لندن على العملاء في المملكة المتحدة. يتم الإخطار بالتعديلات قبل 30 يوماً على الأقل." },
    ],
    note: "ملاحظة: نموذج — يُرجى مراجعته قانونياً قبل الإطلاق.",
  },
  cookiesInactive: "غير مفعّل حالياً – يُحمَّل بعد الموافقة فقط.",
  yourSelection: "اختيارك",
  noSelection: "لم يتم حفظ أي اختيار بعد.",
  withdraw: "سحب الموافقة",
};

const fr: LegalPack = {
  imprint: {
    title: "Mentions légales",
    subtitle: "OmniQora Connect",
    sections: [
      {
        h: "Exploitant",
        body: "ItechLounge Ltd (UK) est l’unique exploitant d’OmniQora."
      },
      {
        h: "Contact",
        body: "hello@itechlounge.co.uk"
      }
    ],
    note: "ItechLounge Ltd (UK)"
  },
  privacy: {
    title: "Politique de confidentialité",
    subtitle: "OmniQora Connect · WhatsApp",
    sections: [
      {
        h: "Exploitant",
        body: "ItechLounge Ltd (UK) exploite OmniQora Connect et gère ses propres données de compte, d’assistance et de sécurité. Nous traitons les conversations pour le compte de l’entreprise contactée, responsable des données de ses clients."
      },
      {
        h: "Messages et commandes",
        body: "WhatsApp (Meta) fournit votre identifiant, votre nom de profil éventuel, vos messages, les horaires et le statut de livraison pour répondre, gérer le panier, transmettre les demandes et suivre les commandes. Pour MealDeck, le vendeur est 313 Brands Ltd. Stripe traite les paiements. Ne communiquez jamais vos données bancaires dans le chat."
      },
      {
        h: "Finalités et bases légales",
        body: "Nous traitons les données nécessaires au contrat, aux obligations légales et à notre intérêt légitime de sécuriser le service. Vous pouvez retirer votre consentement aux communications commerciales et aux cookies facultatifs à tout moment."
      },
      {
        h: "Destinataires et conservation",
        body: "Le personnel habilité et les prestataires d’hébergement, de messagerie et de paiement reçoivent les données nécessaires. Contactez-nous pour connaître les garanties des transferts internationaux. Après traitement des demandes, règlement des litiges et expiration des délais légaux, les données sont supprimées ou anonymisées selon les instructions du responsable."
      },
      {
        h: "Vos droits",
        body: "Pour demander accès, rectification, suppression, limitation ou portabilité, ou pour vous opposer au traitement, écrivez-nous en précisant l’entreprise et la date approximative. Vous pouvez saisir l’ICO ou votre autorité locale."
      }
    ],
    note: "Confidentialité et demandes de suppression · hello@itechlounge.co.uk"
  },
  terms: {
    title: "Conditions générales",
    subtitle: "Pour les clients professionnels (B2B).",
    sections: [
      { h: "1. Champ d'application", body: "Ces conditions s'appliquent à tous les contrats entre ItechLounge Ltd (OmniQora) et des clients professionnels concernant l'utilisation de la plateforme OmniQora (SaaS), du module intégré et de l'édition partenaire." },
      { h: "2. Objet des prestations", body: "OmniQora fournit un logiciel multi-locataires pour piloter la communication client sur plusieurs canaux : boîte partagée, dossiers, processus, assistance IA avec validation humaine, rôles et journaux d'audit." },
      { h: "3. Conclusion du contrat et période d'essai", body: "Le contrat naît avec l'activation de l'espace de travail. Les périodes d'essai se terminent automatiquement et ne basculent en abonnement payant que sur commande explicite." },
      { h: "4. Prix et paiement", body: "Le tarif en vigueur à la commande s'applique ; paiement mensuel ou annuel d'avance. Les composants liés à l'usage sont facturés à la consommation. Tous les prix sont hors TVA." },
      { h: "5. Obligations du client", body: "Le client est responsable des contenus, des consentements de ses clients finaux, du respect des règles des canaux utilisés et de la gestion de ses utilisateurs et rôles. Les identifiants doivent rester confidentiels." },
      { h: "6. Disponibilité", body: "Disponibilité cible de 99,5 % en moyenne mensuelle, hors maintenances annoncées et incidents chez des prestataires tiers." },
      { h: "7. Traitement des données", body: "Un contrat de sous-traitance au sens de l'art. 28 RGPD s'applique en complément et fait partie intégrante du contrat." },
      { h: "8. Durée et résiliation", body: "Les abonnements mensuels sont résiliables à la fin du mois, les abonnements annuels 30 jours avant l'échéance. À la fin du contrat, les données sont exportées sur demande puis supprimées selon les délais définis." },
      { h: "9. Responsabilité", body: "Responsabilité illimitée en cas de dol, de faute lourde, de dommages corporels et au titre de la loi sur la responsabilité du fait des produits ; pour le reste, limitée au dommage prévisible typique et au maximum aux montants payés sur douze mois." },
      { h: "10. Dispositions finales", body: "Le droit allemand et les tribunaux de Berlin s'appliquent aux clients établis en Allemagne ; le droit anglais et les tribunaux de Londres aux clients établis au Royaume-Uni. Les modifications sont notifiées au moins 30 jours à l'avance." },
    ],
    note: "Remarque : modèle — faites-le valider juridiquement avant la mise en ligne.",
  },
  cookiesInactive: "Actuellement inactif – chargé uniquement après consentement.",
  yourSelection: "Votre sélection",
  noSelection: "Aucune sélection enregistrée pour l'instant.",
  withdraw: "Retirer le consentement",
};

export const legalContent: Record<PromoLang, LegalPack> = { de, en, tr, ar, fr };
