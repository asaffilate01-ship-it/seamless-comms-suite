import { runtime } from "./runtime.mjs";
// For the original single-lesson SCOs in sequencePackage. The host owns durable storage.
// A promise cannot satisfy a synchronous SCORM Commit. Never acknowledge an async write.
export function seriesRuntime(state, persist) {
  let cursor = state;
  const unit = state.units[state.current];
  const initial = Object.fromEntries(
    Object.entries(unit).map(([k, v]) => ["cmi." + k, String(v)]),
  );
  const write = (data, move) => {
    const next = persist({
      revision: cursor.revision,
      current: cursor.current,
      values: data,
      move,
    });
    if (
      !next ||
      next.registration !== cursor.registration ||
      next.revision !== cursor.revision + 1
    )
      return false;
    cursor = next;
    return true;
  };
  let closed = false,
    moved = false;
  const api = runtime(true, initial, (values) => {
    if (closed) return false;
    const data = {};
    for (const [k, v] of Object.entries(values))
      data[k.slice(4)] = k === "cmi.progress_measure" ? Number(v) : v;
    return write(data, "stay");
  });
  const finish = api.Terminate;
  api.Terminate = (arg) => {
    const ok = finish(arg);
    if (ok === "true") closed = true;
    return ok;
  };
  return {
    api,
    navigate(move) {
      if (
        moved ||
        !closed ||
        !["previous", "continue"].includes(move) ||
        !write(cursor.units[cursor.current], move)
      )
        throw Error("Unable to change lesson");
      moved = true;
      return cursor;
    },
  };
}
