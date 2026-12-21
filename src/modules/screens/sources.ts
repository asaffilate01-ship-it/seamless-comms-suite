import { connectManifest } from "../connect/product-manifests.ts";
// Only use the labels permitted by each product. Never interpolate arbitrary payloads.
const copy: Record<string, [string, string]> = {
  "order.ready": [
    "Collecting your order?",
    "Check the collection board for your number before coming to the counter.",
  ],
  "collection.ready": [
    "Collection point",
    "Please have your order confirmation ready for our team.",
  ],
  "marketplace.order.ready": [
    "Order collection",
    "Follow the collection board for your order number.",
  ],
  "group_order.closed": [
    "Group orders",
    "Check with your organiser for collection details.",
  ],
  "class.rescheduled": [
    "Class timetables",
    "Please check your learning portal for the latest timetable before going to class.",
  ],
  "trial.reminder": [
    "Trial sessions",
    "Check in at reception with your booking confirmation.",
  ],
  "course.reminder": [
    "Your next session",
    "Check your learner dashboard for the room, start time and preparation notes.",
  ],
  "academy.session_released": [
    "Academy sessions",
    "Visit the academy dashboard to explore the latest learning materials.",
  ],
  "booking.confirmed": [
    "Event check-in",
    "Please have your booking confirmation ready at reception.",
  ],
  "lesson.reminder": [
    "Lesson preparation",
    "Check your booking for the agreed time and meeting point.",
  ],
  "checklist.overdue": [
    "Shift checks",
    "Open Haccora to review and complete your assigned checks.",
  ],
  "driver.arrived": [
    "Vehicle recovery",
    "Check your booking for verified recovery details before meeting the driver.",
  ],
};
export function suggest(product: string, event: string) {
  const manifest = connectManifest(product);
  if (!manifest?.events.includes(event) || !Object.hasOwn(copy, event))
    return null;
  const [title, body] = copy[event];
  return { title, body, source: manifest.name + " · " + event };
}

// Cross-app links carry a fixed template key only. Never hydrate text, audience,
// device IDs, roles or approval decisions from URLs.
export function screenPreset(hash: string) {
  const values = new Map([
    [
      "#screens/collection",
      [
        "Collecting your order?",
        "Please have your order number ready. Our team will let you know when it is ready to collect.",
      ],
    ],
    [
      "#screens/venue",
      [
        "Welcome to our venue",
        "Please ask a member of our team about today’s menu and tell us about any allergies before ordering.",
      ],
    ],
    [
      "#screens/classroom",
      [
        "Before your lesson",
        "Check your timetable and have your learning materials ready. Please ask at reception if you need help finding your room.",
      ],
    ],
    [
      "#screens/training",
      [
        "Ready to learn?",
        "Open your learner dashboard to check the start time and materials for your next session.",
      ],
    ],
    [
      "#screens/reception",
      [
        "Welcome to reception",
        "Please check in with our team and have your appointment confirmation ready.",
      ],
    ],
    [
      "#screens/staff",
      [
        "Team briefing",
        "Check your staff portal for the latest notices before starting your shift.",
      ],
    ],
    [
      "#screens/event",
      [
        "Event check-in",
        "Please have your booking confirmation ready for our team.",
      ],
    ],
    [
      "#screens/dispatch",
      [
        "Operations update",
        "Check your assigned jobs in the secure operations dashboard.",
      ],
    ],
  ] as const as readonly (readonly [string, readonly [string, string]])[]);
  const item = values.get(hash);
  return item ? { title: item[0], body: item[1] } : null;
}
