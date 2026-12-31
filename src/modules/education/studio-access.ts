export const studioNames = {
  skillfinch: "SkillFinch",
  unipathway: "UniPathway",
  traindirekt: "TrainDirekt",
  aldermere: "Aldermere",
  aviation: "Aviation",
  dispatchdeck: "DispatchDeck",
  ilmvero: "Ilmvero",
  lessonahead: "LessonAhead",
  quantminster: "Quantminster",
  stemcoach: "STEMCoach",
};
export type StudioSchool = keyof typeof studioNames;

// The list operation can retry a pending delivery. Only ask for staff grants here.
export async function studioAccess(subject: string, token: string, signal: AbortSignal) {
  if (!subject || !token) throw Error("Session required");
  const res = await fetch("/api/education/v1", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "access" }),
  });
  if (!res.ok) throw Error("Access check failed");
  const grant = await res.json();
  if (
    grant?.subject !== subject ||
    !Array.isArray(grant.institutions) ||
    !grant.institutions.every(
      (s: unknown) => typeof s === "string" && Object.hasOwn(studioNames, s),
    )
  )
    throw Error("Unexpected staff grant");
  return [...new Set<StudioSchool>(grant.institutions)];
}
