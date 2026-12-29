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
export function cutPanel({get,api,safe,download,permission,sources,org}) {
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
    get("cut-track").replaceChildren(...sources.map((s,i)=>new Option(s.label,i)));
  };
}
