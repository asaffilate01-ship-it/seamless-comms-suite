import { schools } from "./course.js";
// No transcript text in the plan. Staff review every suggested boundary.
const stop = new Set(("with that this from here your have then what going like just " +
 "about there into some which when will they want would other also these more " +
 "should know really make look take thing something right okay").split(" "));
function words(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]{3,32}/gu)||[])
    .filter(w=>!stop.has(w) && !/^\d+$/.test(w));
}
function leaders(counts) {
  return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);
}
export function chapters(cues) {
  if (!cues.length) throw Error("Select a recording first.");
  const bins=new Map();
  for(const cue of cues) {
    const n=Math.floor(cue.at/120);
    if(!bins.has(n)) bins.set(n,{at:cue.at,counts:new Map()});
    const {counts}=bins.get(n);
    for(const w of words(cue.text)) counts.set(w,(counts.get(w)||0)+1);
  }
  const rows=[];
  let start=0, counts=new Map(), previous=[];
  function flush() {
    rows.push({at:start,title:leaders(counts).slice(0,3).join(" · ")||"Review segment"});
    counts=new Map();
  }
  for(const bin of bins.values()) {
    const top=leaders(bin.counts);
    const shift=previous.length && !top.some(w=>previous.includes(w));
    if(bin.at-start>=900 || (bin.at-start>=300 && shift)) {
      flush();
      start=bin.at;
    }
    previous=top;
    for(const [w,n] of bin.counts) counts.set(w,(counts.get(w)||0)+n);
  }
  flush();
  return rows;
}
export function overlap(track,others) {
  const phrases=cues=>new Set(cues.map(c=>c.text.trim().toLowerCase().replace(/\s+/g," ")).filter(s=>s.length>=16));
  const own=phrases(track.cues);
  return others.map(other=>{
    const seen=phrases(other.cues);
    let count=0;
    for(const s of own) if(seen.has(s)) count++;
    return count;
  });
}
// Pin the immutable, synthetic-only release shared with the private download handler.
export const windowsKit = Object.freeze({
  name: "Omniqora-Cut-Windows-x64.zip",
  size: 90142760,
  sha256: "78daf05bbcb1a65a2d04b67e65ab62658e215fc3eeae58be5aa6673453c9fdba",
});

async function verifyWindowsKit(file) {
  if (!globalThis.crypto?.subtle) throw Error("Open the studio over HTTPS to verify this kit.");
  const mismatch = "This ZIP does not match the approved Windows kit. Do not run it.";
  if (file.size !== windowsKit.size) throw Error(mismatch);
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
  if (hex !== windowsKit.sha256) throw Error(mismatch);
}

export function cutPanel({get,api,safe,download,permission,sources,org}) {
  get("cut-school").textContent = org;
  get("cut-name").textContent = schools[org];
  get("cut-copy").onclick = async () => {
    const status = get("cut-copied");
    try {
      await navigator.clipboard.writeText(org);
      status.textContent = "School key copied.";
    } catch {
      status.textContent = "Select the school key above and copy it manually.";
    }
  };
  const cues = {
    left: get("cut-cue").textContent,
    right: "At 10 seconds the picture turns amber. Listen for pulses in the right ear only.",
    both: "At 20 seconds the picture turns lavender. Check that the pulses reach both ears together.",
  };
  for (const key of Object.keys(cues)) {
    get("cut-" + key).onclick = () => {
      for (const other of Object.keys(cues))
        get("cut-" + other).setAttribute("aria-pressed", String(other === key));
      get("cut-cue").textContent = cues[key];
    };
  }
  get("cut-windows").onclick = safe(async () => {
    const status = get("cut-result");
    const meter = get("cut-meter");
    meter.hidden = false;
    meter.removeAttribute("value");
    meter.max = windowsKit.size;
    status.textContent = "Checking access and preparing the private download…";
    try {
      const file = await api("cut-windows", {}, true, {
        size: windowsKit.size,
        progress(bytes) {
          meter.value = bytes;
          status.textContent = "Downloading " + Math.floor(bytes * 100 / windowsKit.size) + "%";
        },
      });
      status.textContent = "Checking the ZIP against the approved release…";
      await verifyWindowsKit(file);
      if (!status.isConnected) return;
      download(file, windowsKit.name);
      status.textContent = "ZIP verified. Check your downloads, extract all files and open START-HERE.html.";
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "Download interrupted. Check your connection and retry."
        : error.message;
    } finally {
      meter.hidden = true;
    }
  });
  get("cut-verify").onchange = safe(async ({target}) => {
    const file = target.files[0];
    target.value = "";
    if (!file) return;
    const status = get("cut-verified");
    status.textContent = "Checking this ZIP locally…";
    try {
      await verifyWindowsKit(file);
      status.textContent = "SHA-256 matches the Windows kit. Complete the checklist on the actual PC.";
    } catch (error) {
      status.textContent = error.message;
    }
  });
  get("cut-tool").onclick=safe(async()=>{
    download(await api("cut-workstation",{},true),"Omniqora-Cut.zip");
  });
  get("cut-plan").onclick=safe(async()=>{
    permission();
    const source=sources[Number(get("cut-track").value)];
    if(!source) throw Error("Add an authorised track first.");
    const rows=chapters(source.cues);
    const counts=overlap(source,sources.filter(s=>s!==source));
    const out=get("cut-preview");
    out.replaceChildren();
    const label=document.createElement("p");
    label.textContent=rows.length+" suggested segments. Repeated phrases in other tracks: "+
      (counts.join(", ")||"no comparison track")+". Check timings and remove private terms before export.";
    out.append(label);
    const fields=rows.map(row=>{
      const label=document.createElement("label");
      label.textContent=new Date(row.at*1000).toISOString().slice(11,19);
      const input=document.createElement("input");
      input.value=row.title; input.maxLength=120;
      label.append(input);out.append(label);
      return input;
    });
    const save=document.createElement("button");
    save.type="button";save.textContent="Save private Cut plan";
    save.onclick=safe(async()=>{
      permission();
      if(!sources.includes(source))throw Error("Rebuild the plan for this recording.");
      const plan={format:"oq-cut-1",org,lastCue:source.cues.at(-1).at,
        chapters:rows.map((row,i)=>({at:row.at,title:fields[i].value.trim()||"Lesson "+(i+1)}))};
      download(new Blob([JSON.stringify(plan)],{type:"application/json"}),"plan.cut.json");
    });
    out.append(save);
  });
  return ()=>{
    get("cut-preview").replaceChildren();
    const track = get("cut-track");
    track.replaceChildren(...sources.map((s,i)=>new Option(s.label,i)));
    if (!sources.length) track.add(new Option("Add an authorised track above", ""));
    track.disabled = get("cut-plan").disabled = !sources.length;
  };
}
