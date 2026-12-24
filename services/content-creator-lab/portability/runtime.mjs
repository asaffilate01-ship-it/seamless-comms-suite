// Single-SCO rehearsal adapter. Use only with reviewed first-party material in an isolated player.
// persist() must durably record the snapshot before acknowledging a commit.
export function runtime(modern, initial, persist) {
  let phase = 0,
    error = "0",
    values = { ...initial };
  const prefix = modern ? "cmi." : "cmi.core.";
  const state = prefix + (modern ? "completion_status" : "lesson_status");
  const allowed = new Set([
    state,
    "cmi.suspend_data",
    prefix + "exit",
    prefix + (modern ? "location" : "lesson_location"),
    ...["raw", "min", "max"].map((x) => prefix + "score." + x),
  ]);
  if (modern)
    for (const k of ["progress_measure", "success_status", "score.scaled"])
      allowed.add("cmi." + k);
  const fail = (n) => {
    error = String(n);
    return "false";
  };
  const success = () => {
    error = "0";
    return "true";
  };
  const active = () => phase === 1;
  function commit(arg) {
    if (!active() || arg !== "") return fail(101);
    try {
      if (persist({ ...values }) !== true) return fail(101);
    } catch {
      return fail(101);
    }
    return success();
  }
  const methods = {
    Initialize(arg) {
      if (phase || arg !== "") return fail(101);
      phase = 1;
      return success();
    },
    GetValue(k) {
      if (!active() || !allowed.has(k)) {
        fail(101);
        return "";
      }
      success();
      return (
        values[k] ?? (k === state ? (modern ? "unknown" : "not attempted") : "")
      );
    },
    SetValue(k, v) {
      if (!active() || !allowed.has(k) || typeof v !== "string")
        return fail(101);
      if (k === "cmi.suspend_data" && v.length > (modern ? 64000 : 4096))
        return fail(405);
      if (
        k === state &&
        !(
          modern
            ? ["unknown", "not attempted", "incomplete", "completed"]
            : [
                "passed",
                "failed",
                "completed",
                "incomplete",
                "browsed",
                "not attempted",
              ]
        ).includes(v)
      )
        return fail(405);
      if (
        k === "cmi.success_status" &&
        !["unknown", "passed", "failed"].includes(v)
      )
        return fail(405);
      if (
        (k.includes(".score.") || k === "cmi.progress_measure") &&
        (!v.trim() || !Number.isFinite(Number(v)))
      )
        return fail(405);
      if (
        (k === "cmi.progress_measure" && (+v < 0 || +v > 1)) ||
        (k === "cmi.score.scaled" && Math.abs(+v) > 1)
      )
        return fail(405);
      values[k] = v;
      return success();
    },
    Commit: commit,
    [modern ? "Terminate" : "Finish"](arg) {
      if (commit(arg) === "false") return "false";
      phase = 2;
      return success();
    },
    GetLastError() {
      return error;
    },
    GetErrorString(code) {
      return code === "0" ? "No error" : "Check session and value";
    },
    GetDiagnostic() {
      return error;
    },
  };
  return Object.fromEntries(
    Object.entries(methods).map(([k, v]) => [modern ? k : "LMS" + k, v]),
  );
}
