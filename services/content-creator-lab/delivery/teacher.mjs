import { project } from "../education/connector.mjs";

// Local teacher planning only. Explicit projection excludes notes, answers and identifiers.
export function teacherFile(course, org) {
  if (org !== "ilmvero" || course.school !== "Ilmvero") throw Error("Wrong scope");
  const { title, version, classes } = project(course, org);
  const file = JSON.stringify({
    format: "omniqora.teacher.v1",
    destination: org,
    status: "review",
    title, version,
    lessons: classes.map(({title, objective, workedExample, activity, lab, quiz, homework}) =>
      ({title, objective, workedExample, activity, lab, quiz, homework})),
  });
  if (Buffer.byteLength(file) > 524288) throw Error("Split this course before export");
  return file;
}
