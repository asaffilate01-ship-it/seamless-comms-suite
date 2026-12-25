// Runs on an LMS backend. No token or learner history goes to the browser.
export const institutions = [
  "unipathway",
  "skillfinch",
  "aldermere",
  "traindirekt",
  "quantminster",
  "stemcoach",
  "aviation",
  "dispatchdeck",
  "lessonahead",
  "ilmvero",
];
export const routes = {
  unipathway: "unipathways",
  skillfinch: "skillfinch",
  stemcoach: "stemcoach",
  traindirekt: "traindirekt",
};
export function project(course, institution) {
  if (
    !institutions.includes(institution) ||
    course.code !== institution + "-01" ||
    !course.classes?.length ||
    course.classes.length > 120
  )
    throw Error("Unexpected course scope");
  const text = (v, max = 3000) => {
    if (typeof v !== "string" || !v.trim() || v.length > max)
      throw Error("Invalid lesson text");
    return v;
  };
  return {
    title: text(course.title),
    version: text(course.version),
    classes: course.classes.map(({ content: l, ids }) => {
      if (!Array.isArray(l.slides) || !Number.isInteger(course.count ?? 6) || (course.count ?? 6) < 3 || (course.count ?? 6) > 30 ||
          l.slides.length !== (course.count ?? 6) || l.slides.some(s=>s.kind && s.kind!=="text") || ids.length !== 1)
        throw Error("Invalid lesson structure");
      return {
        title: text(l.title),
        objective: text(course.outcomes[ids[0]]),
        explanation: text(l.explanation),
        workedExample: text(l.workedExample),
        activity: text(l.activity),
        lab: text(l.lab),
        quiz: text(l.quiz),
        homework: text(l.homework),
        revision: text(l.revision),
        reading: text(l.reading),
        slides: l.slides.map((s) => ({
          title: text(s.title, 80),
          body: text(s.body, 400),
          support: text(s.support, 400),
        })),
      };
    }),
  };
}
export async function synchronise({
  origin,
  token,
  institution,
  stage,
  request = fetch,
}) {
  if (
    !institutions.includes(institution) ||
    !/^https:\/\/[a-z0-9.-]+$/i.test(origin) ||
    !token ||
    token.length < 32
  )
    throw Error("No approved binding");
  async function post(action, data = {}) {
    const response = await request(origin + "/api/education/v1", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify({ institution, action, data }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error("Education gateway refused request");
    return response.json();
  }
  const rows = await post("pending");
  if (!Array.isArray(rows) || rows.length > 1) throw Error("Invalid response");
  if (!rows.length) return { status: "idle" };
  const event = rows[0];
  if (
    event.institution !== institution ||
    !Number.isSafeInteger(event.revision) ||
    event.revision < 1 ||
    ![event.id, event.course].every(
      (x) => typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x),
    )
  )
    throw Error("Wrong event scope");
  // The local transaction must persist an inbox row and unique receipt together.
  const receipt = await stage({
    eventId: event.id,
    externalId: event.course,
    institution,
    revision: event.revision,
    content: event.content,
    state: "pending_local_review",
  });
  if (receipt?.id !== event.id || receipt?.durable !== true)
    throw Error("No durable local receipt");
  const ack = await post("ack", { event: event.id });
  if (ack.id !== event.id) throw Error("Acknowledgement mismatch");
  return { status: "staged", eventId: event.id };
}
