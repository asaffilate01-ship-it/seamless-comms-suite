// All session data is local and ephemeral. Never include the meeting link in reports.
export function sessionPanel(root, download) {
  let lesson,
    course,
    urls = [];
  const get = (id) => root.querySelector("#" + id);
  const reset = () => {
    get("recording").pause();
    get("recording").removeAttribute("src");
    get("recording").replaceChildren();
    get("recording").load();
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    for (const item of root.querySelectorAll("input")) item.value = "";
    get("join").removeAttribute("href");
    get("join").hidden = true;
    get("meetingState").textContent = "";
  };
  window.addEventListener("pagehide", reset);
  get("meeting").oninput = () => {
    const link = get("join");
    link.removeAttribute("href");
    link.hidden = true;
    try {
      const u = new URL(get("meeting").value);
      if (
        u.origin !== "https://teams.microsoft.com" ||
        u.username ||
        u.password ||
        !/^\/(l\/meetup-join|meet)\/[a-zA-Z0-9%._:-]+\/?$/.test(u.pathname)
      )
        throw Error();
      link.href = u.href;
      link.hidden = false;
      get("meetingState").textContent = "Check the organiser before joining.";
    } catch {
      get("meetingState").textContent =
        "Enter a Teams meeting URL from your institution.";
    }
  };
  const media = get("recording");
  for (const field of ["clip", "vtt"])
    get(field).onchange = () => {
      media.pause();
      media.removeAttribute("src");
      media.replaceChildren();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls = [];
      const local = (f) => {
        const u = URL.createObjectURL(f);
        urls.push(u);
        return u;
      };
      const clip = get("clip").files[0],
        subs = get("vtt").files[0];
      if (clip && ["video/mp4", "video/webm"].includes(clip.type)) {
        media.src = local(clip);
        if (subs && /\.vtt$/i.test(subs.name)) {
          const track = document.createElement("track");
          track.kind = "captions";
          track.label = "Local captions";
          track.default = true;
          track.src = local(subs.slice(0, subs.size, "text/vtt"));
          media.append(track);
        }
      }
      media.load();
    };
  get("logSession").onclick = () => {
    const fields = ["inRoom", "online", "sessionDate"].map(get);
    if (!fields.every((f) => f.reportValidity())) return;
    const [room, online, date] = fields.map((f) => f.value);
    download(
      new Blob(
        [
          JSON.stringify(
            {
              kind: "staff-headcount-v1",
              institution: course.school,
              course: course.title,
              edition: course.version,
              lesson: lesson.content.title,
              date,
              room: Number(room),
              online: Number(online),
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      "headcount.json",
    );
  };
  return (c, i) => {
    if (c !== course || c.classes[i] !== lesson) {
      reset();
      course = c;
      lesson = c.classes[i];
    }
  };
}
