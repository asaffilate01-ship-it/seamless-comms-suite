// Local rehearsal only. The host must supply a verified actor and scoped policy.
export function advance(state, actor, action, payload) {
  if (
    !actor?.id ||
    (actor.id === state.learner && action !== "appeal") ||
    actor.org !== state.org ||
    actor.mfa !== true ||
    !payload?.reason?.trim()
  )
    throw Error("Missing identity, evidence or institution");
  const s = structuredClone(state);
  const assigned = (role) => actor.role === role && actor.id === s[role];
  const allowed = (role, from) => assigned(role) && from.includes(s.phase);
  if (
    action === "suggest" &&
    allowed("assistant", ["submitted"]) &&
    s.policy === "internal_formative" &&
    s.allowSuggestions === true
  ) {
    if (!payload.text?.trim() || Object.hasOwn(payload, "marks"))
      throw Error("Feedback only");
    s.suggestion = payload.text;
    s.phase = "suggested";
  } else if (
    action === "mark" &&
    allowed("assessor", ["submitted", "suggested", "returned"]) &&
    ["internal_formative", "human_only"].includes(s.policy)
  ) {
    if (
      payload.fullReview !== true ||
      !Array.isArray(payload.marks) ||
      !s.maxima?.length ||
      payload.marks.length !== s.maxima.length ||
      !s.maxima.every(
        (max, i) =>
          Number.isInteger(max) &&
          max > 0 &&
          Number.isInteger(payload.marks[i]) &&
          payload.marks[i] >= 0 &&
          payload.marks[i] <= max,
      )
    )
      throw Error("Full review and criterion marks required");
    s.marks = [...payload.marks];
    s.phase = "marked";
  } else if (
    ["confirm", "return"].includes(action) &&
    allowed("moderator", ["marked"]) &&
    actor.id !== s.assessor
  ) {
    s.phase = action === "confirm" ? "reviewed" : "returned";
  } else if (action === "appeal" && allowed("learner", ["reviewed"])) {
    s.phase = "appealed";
  } else if (
    ["uphold", "reassess"].includes(action) &&
    allowed("appealReviewer", ["appealed"]) &&
    ![s.assessor, s.moderator, s.learner].includes(actor.id)
  ) {
    s.phase = action === "uphold" ? "reviewed" : "returned";
  } else throw Error("Review step unavailable");
  s.history = [
    ...s.history,
    {
      action,
      actor: actor.id,
      role: actor.role,
      reason: payload.reason,
      at: new Date().toISOString(),
      phase: s.phase,
      marks: s.marks?.slice(),
      rubric: s.rubric,
    },
  ];
  return s;
}
