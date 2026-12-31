const $ = (id) => document.getElementById(id);
const token = location.hash.slice(1) || sessionStorage.getItem("voice");
sessionStorage.setItem("voice", token);
history.replaceState(null, "", "/");
let key = "motoresq",
  state,
  epoch = 0,
  playing,
  mic,
  listened = "",
  alerts = false,
  busy = false,
  turn = 0,
  playback = 0;
const tell = (t) => ($("status").textContent = t);
function alertDesk(t) {
  tell(t);
  if (alerts && Notification.permission === "granted")
    new Notification("Omniqora Voice", { body: t });
}
async function api(action, data = {}) {
  const raw = action === "listen";
  const response = await fetch(raw ? "/listen" : "/desk", {
    method: "POST",
    headers: { "X-Session": token },
    body: raw ? data : JSON.stringify({ key, action, ...data }),
  });
  if (!response.ok)
    throw Error(
      raw
        ? "Speech unavailable. Check the local model or type instead."
        : "Check the session, reviewer code, recording and local dependencies.",
    );
  return response.json();
}
window.onunhandledrejection = (e) => {
  tell(e.reason.message);
  $("result").textContent = e.reason.message;
};
function stop() {
  playback++;
  if (playing) playing.pause();
  playing = null;
  window.speechSynthesis?.cancel();
}
function stopMic() {
  if (mic) {
    mic.stream.getTracks().forEach((t) => t.stop());
    mic.ctx.close();
    mic = null;
  }
  $("mic").textContent = "Start mic";
}
function reset() {
  epoch++;
  turn++;
  busy = false;
  stop();
  stopMic();
  $("thread").replaceChildren();
  $("speech").value = "";
  $("code").value = "";
  $("pref").value = "unspecified";
  $("result").textContent = "";
  listened = "";
}
function add(parent, msg) {
  const node = document.createElement("article");
  node.dir = "auto";
  node.textContent = msg;
  parent.append(node);
  return node;
}
function selected() {
  return state?.takes.find((t) => t.id === $("take").value);
}
function showTake() {
  stop();
  const t = selected();
  $("line").textContent = t
    ? t.line + " · " + t.verdict
    : "No private recording available for this business.";
  $("play").disabled = !t;
  $("export").disabled = t?.verdict !== "approved";
  $("approve").disabled = !t || listened !== t.id;
  $("revise").disabled = !t;
  $("result").textContent = "";
}
let seq = 0;
async function refresh(announce = false) {
  const n = ++seq,
    generation = epoch;
  const next = await api("state", { channel: $("channel").value });
  if (n !== seq || epoch !== generation) return;
  state = next;
  if (!$("brand").options.length) {
    for (const [k, label] of Object.entries(state.brands).sort((a, b) =>
      a[1].localeCompare(b[1]),
    ))
      $("brand").add(new Option(label, k));
    $("brand").value = key;
  }
  const saved = state.preference;
  if (announce) {
    $("style").value = saved?.tone || "tailored";
    if (saved) $("language").value = saved.lang;
  }
  $("greeting").replaceChildren(new Option("No recording selected", ""));
  for (const t of state.takes.filter(
    (x) => x.use === "reception" && x.phone === "approved",
  )) {
    $("greeting").add(new Option(t.voice + " · " + t.locale, t.id));
  }
  $("greeting").value = saved?.greeting || "";
  $("greet").disabled = !$("greeting").value;
  $("tone").textContent = state.tone;
  $("team").textContent =
    state.team + " · " + (state.custom ? "TAILORED" : "INTAKE ONLY");
  $("mic").disabled = !state.model;
  $("asr").textContent = state.model
    ? "The local recogniser processes each pause. Use a headset."
    : "Microphone off. A local multilingual model is required. Typed turns work offline.";
  $("count").textContent = state.tickets.length + " open requests";
  $("queue").replaceChildren();
  for (const t of state.tickets) {
    const a = add(
      $("queue"),
      [
        t.kind.toUpperCase(),
        t.language,
        t.team,
        t.preference,
        t.request.slice(0, 6),
      ].join(" · "),
    );
    const b = document.createElement("button");
    b.textContent =
      t.status === "pending" ? "Claim request" : "Close rehearsal";
    b.onclick = async () => {
      b.disabled = true;
      await api("ticket", {
        request: t.request,
        status: t.status === "pending" ? "claimed" : "closed",
      });
      await refresh();
    };
    a.append(b);
  }
  if (!state.tickets.length) add($("queue"), "No handoffs waiting.");
  const current = $("take").value;
  $("take").replaceChildren();
  for (const t of state.takes)
    $("take").add(
      new Option(
        [t.voice, t.locale, t.use, t.number, t.verdict].join(" · "),
        t.id,
      ),
    );
  $("take").value =
    state.takes.find((t) => t.id === current)?.id ||
    state.takes.find((t) => t.voice === state.voice)?.id ||
    state.takes[0]?.id ||
    "";
  const pending = state.takes.filter((t) => t.verdict !== "approved").length;
  $("alerts").textContent = pending + " recordings need review";
  if (announce)
    alertDesk(
      state.brands[key] +
        " · " +
        pending +
        " recordings awaiting pronunciation review. " +
        state.tickets.length +
        " open requests.",
    );
  if (announce || current !== $("take").value) showTake();
}
$("save").onclick = async () => {
  await api("persona", {
    language: $("language").value,
    style: $("style").value,
    greeting: $("greeting").value,
  });
  await refresh(true);
  tell("Saved on this workstation. Live routing stays off.");
};
$("greet").onclick = async () => {
  const generation = epoch;
  stop();
  const id = state.preference?.greeting;
  if (!id) return;
  const version = playback;
  const r = await api("greet", { id });
  if (version !== playback || epoch !== generation) return;
  playing = new Audio("data:audio/wav;base64," + r.audio);
  await playing.play();
};
$("brand").onchange = async () => {
  reset();
  key = $("brand").value;
  state = null;
  $("queue").replaceChildren();
  $("take").replaceChildren();
  showTake();
  $("language").value = ["mealdeck", "unipathways"].includes(key)
    ? "ur"
    : key === "traindirekt"
      ? "de"
      : "en";
  await refresh(true);
};
$("channel").onchange = async () => {
  listened = "";
  $("take").disabled = true;
  $("export").disabled = true;
  $("approve").disabled = true;
  await refresh(true);
  $("take").disabled = false;
};
$("take").onchange = () => {
  listened = "";
  showTake();
};
$("play").onclick = async () => {
  stop();
  const id = selected().id,
    version = playback;
  const r = await api("play", { id });
  if (version !== playback) return;
  playing = new Audio("data:audio/wav;base64," + r.audio);
  playing.onended = () => {
    if (version === playback) {
      listened = id;
      $("approve").disabled = false;
      $("result").textContent = "Ready for pronunciation review.";
    }
  };
  await playing.play();
};
$("stop").onclick = () => {
  stop();
  turn++;
  busy = false;
  tell("Playback interrupted.");
};
$("clear").onclick = () => {
  reset();
  refresh(true);
};
$("notify").onclick = async () => {
  if (!("Notification" in window))
    return tell("Use the local review counts in this browser.");
  alerts = (await Notification.requestPermission()) === "granted";
  if (alerts) refresh(true);
  else tell("Notifications unavailable. The review counts remain active.");
};
for (const op of ["approve", "revise"])
  $(op).onclick = async () => {
    const t = selected(),
      version = epoch;
    if (!t || (op === "approve" && listened !== t.id)) return;
    const code = $("code").value;
    $("code").value = "";
    await api("decide", {
      id: t.id,
      channel: $("channel").value,
      verdict: op === "approve" ? "approved" : "revise",
      name: $("name").value,
      code,
    });
    if (version !== epoch) return;
    listened = "";
    await refresh(true);
    $("result").textContent = "Decision saved locally. No public release.";
  };
$("export").onclick = async () => {
  const version = epoch;
  const r = await api("export", {
    id: selected().id,
    channel: $("channel").value,
  });
  if (version === epoch)
    $("result").textContent =
      "Private proof saved in private/exports/" + r.file;
};
function speak(r) {
  const s = window.speechSynthesis;
  if (!$("speak").checked) return;
  const v = s
    ?.getVoices()
    .find((x) => x.localService && x.lang.split(/[-_]/)[0] === r.language);
  if (!v)
    return tell("No matching local voice. Read the reply in the conversation.");
  const u = new SpeechSynthesisUtterance(r.reply);
  u.rate =
    { warm: 0.95, patient: 0.83, concise: 1.08 }[state.preference?.tone] || 1;
  u.voice = v;
  u.lang = v.lang;
  s.speak(u);
}
async function send(text, acoustic) {
  if (busy || !text.trim()) return;
  stop();
  busy = true;
  const ticket = ++turn;
  try {
    const r = await api("turn", {
      text,
      language: $("language").value,
      acoustic,
      request: crypto.randomUUID(),
      preference: $("pref").value,
    });
    if (ticket !== turn) return;
    $("language").value = r.language;
    const log = $("thread");
    add(log, text);
    add(log, r.reply);
    log.scrollTop = log.scrollHeight;
    $("speech").value = "";
    if (r.request)
      alertDesk(r.team + " · " + r.kind + " for review. No external action.");
    else tell("Draft answer · " + r.language);
    await refresh();
    if (ticket === turn) speak(r);
  } finally {
    if (ticket === turn) busy = false;
  }
}
$("call").onsubmit = (e) => {
  e.preventDefault();
  send($("speech").value);
};
$("speech").oninput = stop;
$("mic").onclick = async () => {
  if (mic) {
    stopMic();
    turn++;
    busy = false;
    return;
  }
  const version = epoch;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  if (version !== epoch || mic) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  try {
    const ctx = new AudioContext({ sampleRate: 16000 });
    mic = { ctx, stream };
    const source = ctx.createMediaStreamSource(stream),
      node = ctx.createScriptProcessor(1024, 1, 1);
    let chunks = [],
      quiet = 0,
      active = false,
      loud = 0;
    node.onaudioprocess = (e) => {
      if (mic?.ctx !== ctx) return;
      const samples = e.inputBuffer.getChannelData(0);
      const frame = Int16Array.from(samples, (x) =>
        Math.round(32767 * Math.max(-1, Math.min(1, x))),
      );
      const rms = Math.sqrt(
        samples.reduce((v, x) => v + x * x, 0) / samples.length,
      );
      loud = rms > 0.024 ? loud + 1 : 0;
      chunks.push(frame);
      if (!active && loud >= 2) {
        active = true;
        stop();
        turn++;
        busy = false;
        tell("Listening…");
      }
      if (!active) {
        if (chunks.length > 5) chunks.shift();
        return;
      }
      quiet = rms > 0.017 ? 0 : quiet + 1;
      if (quiet < 10 && chunks.length < 230) return;
      const data = new Int16Array(chunks.length * 1024);
      chunks.forEach((c, i) => data.set(c, i * 1024));
      chunks = [];
      quiet = 0;
      active = false;
      loud = 0;
      const id = turn;
      api("listen", data.buffer)
        .then((r) => {
          if (id === turn && mic?.ctx === ctx) return send(r.text, r.acoustic);
        })
        .catch((err) => {
          if (id === turn) tell(err.message);
        });
    };
    source.connect(node);
    node.connect(ctx.destination);
    await ctx.resume();
    $("mic").textContent = "Stop mic";
    tell("Microphone on. Pause after each test sentence.");
  } catch (e) {
    stopMic();
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
};
window.addEventListener("pagehide", reset);
refresh(true);
