// All session data is local and ephemeral. Never include the meeting link in reports.
export function sessionPanel(root, download) {
  let lesson,
    course,
    urls = [];
  const get = (id) => root.querySelector("#" + id);
  let cues=[],fired=new Set();
  const renderCues=()=>{
    const box=get("cueList");box.replaceChildren();
    for(const cue of cues){
      const button=document.createElement("button");
      button.textContent="Remove · "+cue.time+"s · "+cue.question;
      button.onclick=()=>{cues=cues.filter(x=>x!==cue);renderCues()};
      box.append(button);
    }
  };
  const prompt=get("cuePrompt");
  const identify=()=>JSON.stringify([course.school,course.code,course.version,course.title,course.classes.indexOf(lesson),lesson.content.title]);
  const valid=c=>Number.isInteger(c?.time)&&c.time>=0&&c.time<=86400&&typeof c.question==="string"&&c.question.trim()&&c.question.length<=1000;
  get("cueAdd").onclick=()=>{
    const cue={time:get("cueTime").valueAsNumber,question:get("cueText").value.trim()||lesson.content.quiz};
    if(!valid(cue)||cues.length>=50||cues.some(x=>x.time===cue.time))return prompt.textContent="Choose a unique whole second and a question up to 1,000 characters.";
    cues.push(cue);cues.sort((a,b)=>a.time-b.time);renderCues();prompt.textContent="Checkpoint added";
  };
  get("cueSave").onclick=()=>download(new Blob([JSON.stringify({edition:identify(),cues})],{type:"application/json"}),"checkpoints.json");
  get("cueLoad").onchange=async e=>{
    const f=e.target.files[0],expected=identify();e.target.value="";
    try{
      if(!f||f.size>250000)throw Error();
      const x=JSON.parse(await f.text());
      if(expected!==identify())return;
      if(x.edition!==expected||!Array.isArray(x.cues)||x.cues.length>50||!x.cues.every(valid)||new Set(x.cues.map(y=>y.time)).size!==x.cues.length)throw Error();
      cues=x.cues.sort((a,b)=>a.time-b.time);fired.clear();renderCues();prompt.textContent="Prompts loaded";
    }catch{prompt.textContent="Choose a valid cue list for this lesson and edition."}
  };
  const reset = () => {
    cues=[];fired.clear();renderCues();get("cueText").value="";prompt.replaceChildren();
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
  media.ontimeupdate=()=>{
    if(media.paused||media.seeking)return;
    const cue=cues.find(x=>x.time<=media.currentTime&&!fired.has(x.time));
    if(!cue)return;
    fired.add(cue.time);media.pause();prompt.textContent=cue.question;
    const resume=document.createElement("button");resume.textContent="Continue video";
    resume.onclick=()=>{prompt.replaceChildren();void media.play().catch(()=>{prompt.textContent="Press play to resume."})};
    prompt.append(resume);resume.focus();
  };
  media.onseeked=()=>{for(const time of fired)if(time>=media.currentTime)fired.delete(time)};
  for (const field of ["clip", "vtt"])
    get(field).onchange = () => {
      fired.clear();prompt.replaceChildren();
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
