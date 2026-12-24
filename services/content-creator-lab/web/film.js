// Local-only video support. Authored checkpoint times are optional; no files leave this device.
export function filmControls() {
  const video = $("film"),
    source = $("video"),
    cue = $("cue"),
    message = $("cueMessage");
  let fired = false,
    captionURL;
  function reset() {
    video.pause();
    video.removeAttribute("src");
    video.replaceChildren();
    video.load();
    video.hidden = true;
    source.value = "";
    $("captions").value = "";
    message.textContent = "";
    $("questionLink").hidden = true;
    if (url) URL.revokeObjectURL(url);
    if (captionURL) URL.revokeObjectURL(captionURL);
    captionURL = url = undefined;
    fired = false;
  }
  source.onchange = () => {
    const f = source.files[0];
    reset();
    if (!f || !f.type.startsWith("video/")) return;
    video.src = url = URL.createObjectURL(f);
    video.hidden = false;
  };
  $("captions").onchange = () => {
    const f = $("captions").files[0];
    if (
      !f ||
      video.hidden ||
      !f.name.toLowerCase().endsWith(".vtt") ||
      f.size > 2000000
    )
      return;
    if (captionURL) URL.revokeObjectURL(captionURL);
    const track = document.createElement("track");
    track.kind = "captions";
    track.label = de ? "Untertitel" : "Captions";
    track.srclang = de ? "de" : "en";
    track.default = true;
    track.src = captionURL = URL.createObjectURL(f);
    video.replaceChildren(track);
    track.track.mode = "showing";
  };
  cue.onchange = () => {
    fired = false;
    message.textContent = "";
  };
  video.ontimeupdate = () => {
    const at = cue.valueAsNumber;
    if (
      fired ||
      video.hidden ||
      !Number.isFinite(at) ||
      at <= 0 ||
      video.currentTime < at ||
      at >= video.duration
    )
      return;
    video.pause();
    fired = true;
    message.textContent =
      data.classes[i].practice?.prompt || data.classes[i].quiz;
    $("questionLink").hidden = false;
  };
  $("questionLink").onclick = () => {
    $("prompt").tabIndex = -1;
    $("prompt").focus();
  };
  $("classes").addEventListener("change", () => {
    reset();
    cue.value = "";
    $("questionLink").hidden = true;
  });
}
