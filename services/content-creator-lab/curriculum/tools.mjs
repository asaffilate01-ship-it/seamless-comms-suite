// Local, read-only stdio tools. Only give a trusted operator access to the private snapshot.
import { DatabaseSync } from "node:sqlite";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
export function tools(db, org) {
  if (!db.prepare("select 1 from destination where org=?").get(org))
    throw Error("Unknown scope");
  const handlers = {
    programmes: () =>
      db
        .prepare(
          "select p.id,p.title,p.edition,p.status,w.sessions,w.planned_minutes from programme p join destination d on d.programme_id=p.id join workload w on w.programme_id=p.id where d.org=? order by p.id",
        )
        .all(org),
    lesson_briefs: ({ id }) =>
      db
        .prepare(
          "select t.session_no,t.day_no,t.minutes,l.title,l.objective from timetable t join destination d on d.programme_id=t.programme_id join lesson l on t.lesson_id=l.id where d.org=? and t.programme_id=? order by t.session_no",
        )
        .all(org, id),
    material_coverage: ({ id }) =>
      db
        .prepare(
          "select t.session_no,l.title,count(distinct m.kind) as public_fields, max(case when p.lesson_id is null then 0 else 1 end) as has_interactive_check from timetable t join destination d on d.programme_id=t.programme_id join lesson l on l.id=t.lesson_id left join material m on m.lesson_id=l.id and m.audience='practice' left join practice_item p on p.lesson_id=l.id where d.org=? and t.programme_id=? group by t.session_no,l.title order by t.session_no",
        )
        .all(org, id),
    teaching_load: ({ id }) =>
      db
        .prepare(
          "select t.day_no,count(*) as sessions,sum(t.minutes) as planned_minutes from timetable t join destination d on t.programme_id=d.programme_id where d.org=? and t.programme_id=? group by t.day_no order by t.day_no",
        )
        .all(org, id),
    review_queue: ({ id }) =>
      db
        .prepare(
          "select gate,owner_role,state from review_task r join destination d on r.programme_id=d.programme_id where d.org=? and r.programme_id=?",
        )
        .all(org, id),
  };
  return (m) => {
    const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result });
    const fail = (code) => ({
      jsonrpc: "2.0",
      id: m.id,
      error: { code, message: "Unsupported request or invalid arguments" },
    });
    if (m.id === undefined) return;
    if (m.method === "initialize")
      return ok({
        protocolVersion: "2025-06-18",
        serverInfo: { name: "private-curriculum", version: "1.0.0" },
        capabilities: { tools: {} },
      });
    if (m.method === "ping") return ok({});
    if (m.method === "tools/list")
      return ok({
        tools: Object.keys(handlers).map((name) => ({
          name,
          description: "Read scoped draft " + name.replaceAll("_", " "),
          inputSchema: {
            type: "object",
            properties: name === "programmes" ? {} : { id: { type: "string" } },
            required: name === "programmes" ? [] : ["id"],
            additionalProperties: false,
          },
        })),
      });
    if (m.method !== "tools/call") return fail(-32601);
    const { name, arguments: args = {} } = m.params || {};
    if (
      typeof name !== "string" ||
      !Object.hasOwn(handlers, name) ||
      !args ||
      typeof args !== "object" ||
      Array.isArray(args) ||
      Object.keys(args).some((k) => k !== "id") ||
      (name === "programmes"
        ? Object.keys(args).length
        : typeof args.id !== "string" || args.id.length > 100)
    )
      return fail(-32602);
    return ok({
      content: [{ type: "text", text: JSON.stringify(handlers[name](args)) }],
    });
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const db = new DatabaseSync(process.argv[2], { readOnly: true });
  const handle = tools(db, process.argv[3]);
  for await (const line of createInterface({ input: process.stdin })) {
    try {
      const response = handle(JSON.parse(line));
      if (response) console.log(JSON.stringify(response));
    } catch {
      console.log(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Invalid JSON request" },
        }),
      );
    }
  }
  db.close();
}
