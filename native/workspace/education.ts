// Shared public contract. Never import server targets or credentials into clients.
export const institutions = [
  "SkillFinch",
  "UniPathway",
  "TrainDirekt",
  "Aldermere",
  "STEMCoach",
  "Aviation",
  "DispatchDeck",
  "Quantminster",
  "LessonAhead",
  "Ilmvero",
];

export function educationCounts(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid response");
  const { service, storage, receivers } = value as Record<string, unknown>;
  if (
    service !== "Omniqora Education v1" ||
    typeof storage !== "number" ||
    typeof receivers !== "number" ||
    !Number.isInteger(storage) ||
    !Number.isInteger(receivers) ||
    receivers < 0 ||
    receivers > storage ||
    storage > institutions.length
  )
    throw Error("Unexpected education health result");
  return { storage, receivers };
}

export function educationSummary(counts: ReturnType<typeof educationCounts>, de = false) {
  const { storage, receivers } = counts;
  const n = institutions.length;
  return de
    ? `${storage}/${n} Speicherbereiche · ${receivers}/${n} Empfangsstellen erreichbar. Zwischengespeicherter Stand. Keine Kursfreigabe.`
    : `${storage}/${n} storage spaces · ${receivers}/${n} receivers responding. Cached check only. Course approval is separate.`;
}
