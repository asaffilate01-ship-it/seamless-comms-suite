export type ConnectProductManifest = {
  product: string;
  receiptOnly?: boolean;
  name: string;
  events: string[];
  tools: string[];
};

export const CONNECT_PRODUCT_MANIFESTS: ConnectProductManifest[] = [
  // Teaching notifications only. No user, portfolio or broker payloads.
  { product: "quantminster", name: "Quantminster Academy", tools: [], receiptOnly: true, events: ["academy.session_released", "academy.review_ready"] },
  // Receipt pilots accept only event labels and opaque routing IDs.
  { product: "lawquo", name: "Lawquo", tools: [], receiptOnly: true, events: ["portal.notice_ready","appointment.reminder"] },
  { product: "formationgenie", name: "Formation Genie", tools: [], receiptOnly: true, events: ["filing.reminder","portal.notice_ready"] },
  { product: "mealdeck", name: "MealDeck", tools: [], receiptOnly: true, events: ["order.confirmed","order.ready","order.out_for_delivery","group_order.closed"] },
  { product: "dulcis", name: "Dulcis", tools: [], events: ["cake.enquiry", "quote.ready", "order.confirmed", "collection.ready"] },
  { product: "kindelo", name: "Kindelo", tools: [], events: ["portal.notice_ready", "appointment.reminder"] },
  // Event declarations only. Each deployment requires a separately authorised binding.
  { product: "eventplanr", name: "EventPlanr", tools: [], events: [
    "booking.requested", "booking.confirmed", "booking.cancelled", "booking.hold_expiring",
    "supplier.replied", "payment.confirmed", "payment.refunded",
  ] },
  { product: "unipathways", name: "UniPathway", tools: [], events: [
    "admission.received", "trial.confirmed", "trial.reminder", "class.rescheduled", "tutor.application_received",
  ] },
  { product: "skillfinch", name: "SkillFinch", tools: [], events: ["enrolment.confirmed", "course.reminder", "support.updated"] },
  { product: "motoresq", name: "MotoResQ", tools: [], events: ["recovery.accepted", "driver.assigned", "driver.arrived", "recovery.completed"] },
  { product: "xpertjobs", name: "XpertJobs", tools: [], events: ["application.received", "interview.scheduled", "application.updated"] },
  { product: "epos", name: "Café 1 EPOS", tools: [], events: ["order.confirmed", "order.ready", "catering.enquiry"] },
  {
    product: "lessonahead",
    name: "LessonAhead",
    events: [
      "lesson.requested",
      "lesson.confirmed",
      "lesson.reminder",
      "lesson.cancelled",
      "enquiry.created",
      "verification.expiring",
      "smartfill.offer",
      "whatsapp.inbound",
    ],
    tools: [
      "search_instructors",
      "get_availability",
      "request_lesson",
      "get_lesson_status",
      "reply_to_enquiry",
      "get_notification_preferences",
      "handoff_to_human",
    ],
  },
  {
    product: "courier-broker",
    name: "Courier Broker OS",
    events: [
      "courier.driver.offer",
      "courier.driver.reminder",
      "courier.delivery.collected",
      "courier.delivery.out_for_delivery",
      "courier.delivery.completed",
      "courier.delivery.exception",
      "courier.compliance.expiring",
    ],
    tools: [
      "quote_delivery",
      "create_booking",
      "track_delivery",
      "reschedule_delivery",
      "cancel_delivery",
      "get_driver_eta",
      "report_delivery_problem",
    ],
  },
  {
    product: "sparesgrid",
    name: "SparesGrid",
    events: ["parts.quote.ready", "parts.order.status", "parts.supplier.reply"],
    tools: [
      "vehicle_lookup",
      "identify_part",
      "check_fitment",
      "search_suppliers",
      "request_quote",
      "create_order",
      "track_order",
    ],
  },
  {
    product: "autohashi",
    name: "AutoHashi",
    events: ["vehicle.match.found", "inspection.updated", "shipping.updated", "document.required"],
    tools: [
      "vehicle_search",
      "auction_search",
      "inspection_request",
      "landed_cost",
      "shipping_status",
      "document_request",
    ],
  },
  {
    product: "zivvo",
    name: "Zivvo",
    events: [
      "vehicle.lead.created",
      "valuation.ready",
      "appointment.reminder",
      "inspection.updated",
    ],
    tools: [
      "vehicle_lookup",
      "stock_search",
      "valuation_create",
      "lead_qualify",
      "appointment_book",
      "inspection_request",
      "crm_update",
    ],
  },
  {
    product: "dishbee",
    name: "Dishbee",
    events: ["order.confirmed", "order.ready", "order.out_for_delivery", "booking.reminder"],
    tools: ["get_menu", "create_order", "track_order", "book_table", "report_order_problem"],
  },
  {
    product: "dishbee-plus",
    name: "Dishbee+",
    events: [
      "marketplace.vendor.created",
      "marketplace.vendor.status",
      "marketplace.catalogue.updated",
      "marketplace.order.created",
      "marketplace.order.paid",
      "marketplace.order.accepted",
      "marketplace.order.ready",
      "marketplace.order.out_for_delivery",
      "marketplace.order.completed",
      "marketplace.order.cancelled",
      "marketplace.refund.updated",
      "marketplace.delivery.exception",
    ],
    tools: [
      "search_marketplace",
      "get_vendor",
      "get_catalogue",
      "create_marketplace_order",
      "track_marketplace_order",
      "quote_delivery",
      "create_delivery",
      "cancel_delivery",
      "get_customer_rewards",
      "report_marketplace_problem",
    ],
  },
  {
    product: "haccora",
    name: "Haccora",
    events: ["compliance.alert", "temperature.alert", "checklist.overdue", "incident.created"],
    tools: [
      "get_alerts",
      "get_compliance_status",
      "get_temperature",
      "complete_check",
      "create_incident",
    ],
  },
  {
    product: "fleetora",
    name: "Fleetora",
    events: [
      "fleet.route.planned",
      "fleet.route.dispatched",
      "fleet.delivery.status",
      "fleet.delivery.exception",
      "fleet.driver.location",
      "fleet.route.shadow_compared",
    ],
    tools: [
      "optimise_route",
      "create_dispatch_job",
      "assign_driver",
      "get_driver_eta",
      "track_delivery",
      "report_delivery_problem",
    ],
  },
  {
    product: "fleetpulse-uae",
    name: "FleetPulse UAE",
    events: [
      "fleet.route.planned",
      "fleet.route.dispatched",
      "fleet.delivery.status",
      "fleet.delivery.exception",
      "fleet.driver.location",
      "fleet.route.shadow_compared",
    ],
    tools: [
      "optimise_route",
      "create_dispatch_job",
      "assign_driver",
      "get_driver_eta",
      "track_delivery",
      "report_delivery_problem",
    ],
  },
  {
    product: "nafsi",
    name: "Nafsi",
    events: [
      "nafsi.release.deployed",
      "nafsi.service.health.changed",
      "nafsi.entitlement.summary.changed",
      "nafsi.dua.review.completed",
      "nafsi.dua.published",
      "nafsi.ai.run.completed",
      "nafsi.ai.safety.signal",
      "nafsi.whatsapp.consent.changed",
      "nafsi.parity.batch.completed",
      "nafsi.delivery.failed",
    ],
    tools: [
      "get_launch_readiness",
      "get_dua_catalogue_coverage",
      "retrieve_verified_dua",
      "retrieve_verified_evidence",
      "draft_daily_plan",
      "get_ai_allowance",
    ],
  },
];

export const connectManifest = (product: string) =>
  CONNECT_PRODUCT_MANIFESTS.find((m) => m.product === product);

export function receiptAllowed(product: string, event: {
  message?: unknown; recipient?: unknown; metadata: Record<string,unknown>
}) {
  const manifest = connectManifest(product);
  return !!manifest && (!manifest.receiptOnly ||
    (event.message === undefined && event.recipient === undefined && !Object.keys(event.metadata).length));
}
