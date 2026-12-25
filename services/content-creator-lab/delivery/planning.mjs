// A planner is supplied by the institution, never by the session request.
// Windows are absolute UTC milliseconds, with an exclusive end.
const step = 15 * 60000;
const covers = (w, start, end) =>
  w?.verified === true && Number.isSafeInteger(w.from) && Number.isSafeInteger(w.until) &&
  w.from <= start && end <= w.until;

export function planner(db, [org, tenant], tutor, policy, seats, now) {
  const rooms = Array.isArray(policy?.rooms) ? policy.rooms : [];
  const windows = policy?.availability?.[tutor];
  const busy = db.prepare(
    "select 1 from edu_session where org=? and tenant=? and (teacher=? or room=?) and start<? and finish>?"
  );
  const eligible = rooms.filter(r => r && typeof r.id === "string" &&
    /^[a-zA-Z0-9_-]{1,80}$/.test(r.id) && rooms.filter(x=>x?.id===r.id).length===1 &&
    Number.isSafeInteger(seats) && seats > 0 && Number.isSafeInteger(r.capacity) &&
    r.capacity >= seats && Array.isArray(r.modes));
  function available(room, mode, start, end) {
    return start >= now && end > start && Number.isSafeInteger(end) &&
      eligible.some(r=>r.id===room && r.modes.includes(mode) && covers(r,start,end)) &&
      Array.isArray(windows) && windows.some(w=>covers(w,start,end)) &&
      !busy.get(org,tenant,tutor,room,end,start);
  }
  function suggestions(minutes) {
    const options = [];
    const duration = minutes * 60000;
    if (!eligible.length || !Array.isArray(windows) || !Number.isSafeInteger(duration) || duration <= 0) return options;
    for(let start=Math.ceil(now/step)*step;start+duration<=now+7*86400000;start+=step){
      for(const r of eligible) {
        const mode = ["classroom","live"].find(m=>available(r.id,m,start,start+duration));
        if (!mode) continue;
        options.push({room:r.id,mode,start,finish:start+duration});
        if(options.length===3) return options;
      }
      if(options.at(-1)?.start===start) start+=Math.ceil(duration/step)*step-step;
    }
    return options;
  }
  return {available,suggestions};
}
