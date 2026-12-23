export function present(
  { slides, title, quiz, revision, homework },
  start = 0,
) {
  const view = document.createElement("dialog");
  view.setAttribute("aria-label", "Class presentation");
  view.innerHTML =
    '<div id="stage" aria-live="polite"></div><canvas aria-label="Annotation layer"></canvas><footer><button data-prev>Previous</button><button data-next>Next</button><button data-pen aria-pressed="false">Pen</button><button data-clear>Clear ink</button><button data-quiz>Practice</button><button data-full>Full screen</button><button data-close>End class</button></footer>';
  const q = (s) => view.querySelector(s),
    stage = q("#stage"),
    canvas = q("canvas"),
    ctx = canvas.getContext("2d");
  let position = start,
    practice = false;
  document.body.append(view);
  view.showModal();
  const reset = () => {
    canvas.width = stage.clientWidth;
    canvas.height = stage.clientHeight;
  };
  const observer = new ResizeObserver(reset);
  observer.observe(stage);
  function draw() {
    stage.replaceChildren();
    const s = slides[position];
    const rows = practice
      ? [
          ["small", title],
          ["h2", quiz],
          ["p", revision],
          ["small", homework],
        ]
      : [
          ["small", title + " · " + (position + 1) + " / " + slides.length],
          ["h2", s.title],
          ["p", s.body],
          ["small", s.support],
        ];
    for (const [tag, text] of rows) {
      const el = document.createElement(tag);
      el.dir = "auto";
      el.textContent = text;
      stage.append(el);
    }
    q("[data-prev]").disabled = practice || position === 0;
    q("[data-next]").disabled = practice || position === slides.length - 1;
    q("[data-quiz]").textContent = practice ? "Slides" : "Practice";
    stage.scrollTop = 0;
    reset();
  }
  q("[data-prev]").onclick = () => {
    position--;
    draw();
  };
  q("[data-next]").onclick = () => {
    position++;
    draw();
  };
  q("[data-quiz]").onclick = () => {
    practice = !practice;
    draw();
  };
  q("[data-pen]").onclick = (e) =>
    e.target.setAttribute(
      "aria-pressed",
      String(canvas.classList.toggle("draw")),
    );
  q("[data-clear]").onclick = reset;
  q("[data-full]").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      q("[data-full]").textContent = "Full screen unavailable";
    }
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(e.offsetX, e.offsetY);
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      ctx.strokeStyle = "#fed562";
      ctx.lineWidth = 4;
      ctx.lineTo(e.offsetX, e.offsetY);
      ctx.stroke();
    }
  };
  view.onkeydown = (e) => {
    if (e.key === "ArrowRight") q("[data-next]").click();
    if (e.key === "ArrowLeft") q("[data-prev]").click();
  };
  q("[data-close]").onclick = () => view.close();
  view.onclose = () => {
    observer.disconnect();
    view.remove();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  draw();
  q("[data-next]").focus();
}
