import type { PromoLang } from "@/lib/promo-content";
export const capabilitiesContent = {
  de: {
    nav: "Leistungen",
    title: "Was wir für Sie übernehmen",
    note: "Wir stimmen Umfang und Verfügbarkeit vor dem Start mit Ihnen ab.",
    groups: [
      {
        key: "reception",
        title: "Kundenservice",
        intro: "Anfragen bündeln, Rückrufe planen und Zuständigkeiten klären.",
      },
      {
        key: "ecosystem",
        title: "Gastronomie und Handel",
        intro:
          "Bestellungen je Standort koordinieren, Speisekarten pflegen und die Küche informieren.",
      },
      {
        key: "procurement",
        title: "Bildung und Beratung",
        intro: "Kurse organisieren, Lernfortschritte begleiten und Feedback einholen.",
      },
      {
        key: "governance",
        title: "Finanzen und Prüfung",
        intro: "Zahlungen abgleichen, Übernahmen vorbereiten und Nachweise ordnen.",
      },
    ],
  },
  en: {
    nav: "Capabilities",
    title: "What we can manage for you",
    note: "We agree on scope, availability and fees with you before activation.",
    groups: [
      {
        key: "reception",
        title: "Customer care",
        intro:
          "Bring enquiries together, schedule callbacks and give each customer a clear point of contact.",
      },
      {
        key: "ecosystem",
        title: "Hospitality and retail",
        intro:
          "Coordinate orders by location, keep menus current and give kitchen teams a clear view of what to prepare.",
      },
      {
        key: "procurement",
        title: "Education and training",
        intro: "Organise classes, track learner progress and gather feedback across your centres.",
      },
      {
        key: "governance",
        title: "Finance and assurance",
        intro: "Reconcile payments, prepare for acquisitions and organise evidence for audits.",
      },
    ],
  },
  tr: {
    nav: "Hizmetler",
    title: "Sizin için neler yapabiliriz?",
    note: "Hizmet kapsamını, uygunluğu ve ücretleri başlamadan önce birlikte belirleriz.",
    groups: [
      {
        key: "reception",
        title: "Müşteri hizmetleri",
        intro: "Talepleri toplayın, geri aramaları planlayın ve sorumluları belirleyin.",
      },
      {
        key: "ecosystem",
        title: "Yeme içme ve perakende",
        intro: "Siparişleri şubeye göre yönetin, menüleri güncelleyin ve mutfağı bilgilendirin.",
      },
      {
        key: "procurement",
        title: "Eğitim",
        intro: "Dersleri düzenleyin, ilerlemeyi izleyin ve geri bildirim alın.",
      },
      {
        key: "governance",
        title: "Finans ve denetim",
        intro: "Ödemeleri karşılaştırın, satın almalara hazırlanın ve belgeleri düzenleyin.",
      },
    ],
  },
  ar: {
    nav: "الخدمات",
    title: "ما نقدّمه لأعمالك",
    note: "نتفق معك على نطاق الخدمة وتوفرها ورسومها قبل التفعيل.",
    groups: [
      {
        key: "reception",
        title: "خدمة العملاء",
        intro: "اجمع الاستفسارات وحدد مواعيد الاتصال والمسؤول عن كل طلب.",
      },
      {
        key: "ecosystem",
        title: "المطاعم والتجزئة",
        intro: "نسّق الطلبات حسب الفرع وحدّث القوائم وأبلغ المطبخ بما يجب تحضيره.",
      },
      {
        key: "procurement",
        title: "التعليم والتدريب",
        intro: "نظّم الدروس وتابع تقدّم المتعلمين واجمع ملاحظاتهم.",
      },
      {
        key: "governance",
        title: "المالية والتدقيق",
        intro: "طابق المدفوعات واستعد للاستحواذ ورتّب مستندات التدقيق.",
      },
    ],
  },
  fr: {
    nav: "Services",
    title: "Ce que nous pouvons gérer pour vous",
    note: "Nous convenons du périmètre, de la disponibilité et des tarifs avant activation.",
    groups: [
      {
        key: "reception",
        title: "Service client",
        intro: "Centralisez les demandes, planifiez les rappels et désignez un interlocuteur.",
      },
      {
        key: "ecosystem",
        title: "Restauration et commerce",
        intro: "Répartissez les commandes par site, actualisez les menus et informez la cuisine.",
      },
      {
        key: "procurement",
        title: "Formation",
        intro: "Organisez les cours, suivez les progrès et recueillez les avis.",
      },
      {
        key: "governance",
        title: "Finance et audit",
        intro: "Rapprochez les paiements, préparez les acquisitions et classez les justificatifs.",
      },
    ],
  },
} satisfies Record<
  PromoLang,
  {
    nav: string;
    title: string;
    note: string;
    groups: { key: string; title: string; intro: string }[];
  }
>;
