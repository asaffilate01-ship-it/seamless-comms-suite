export function equipment(parent) {
  const panel = document.createElement("details");
  panel.innerHTML =
    '<summary>Classroom and device checks</summary><p>Use the actual classroom display or installed app. Connect the external screen and speakers. Draw on the canvas, test sound and compare the projected corners. These results stay on this device.</p><p class="screen"></p><canvas width="900" height="240" aria-label="Draw here to test pen, mouse or touch"></canvas><div class="bar"><button data-action="audio">Play test tone</button><button data-action="full">Test full screen</button><button data-action="clear">Clear drawing</button><button data-action="report">Download check record</button></div><p role="status"></p><label>Device, app version and observations<textarea placeholder="Record screen, touch, audio and any failures. No personal information."></textarea></label>';
  parent.append(panel);
  const canvas = panel.querySelector("canvas"),
    ctx = canvas.getContext("2d"),
    msg = panel.querySelector("[role=status]"),
    observations = new Set();
  const screen = () =>
    innerWidth +
    " × " +
    innerHeight +
    " CSS pixels · " +
    (matchMedia("(display-mode: standalone)").matches
      ? "standalone display"
      : "browser display") +
    " · reported touch points " +
    navigator.maxTouchPoints;
  panel.querySelector(".screen").textContent = screen();
  function clear() {
    ctx.fillStyle = "#123348";
    ctx.fillRect(0, 0, 900, 240);
    ctx.fillStyle = "#96f1ce";
    for (const x of [6, 870])
      for (const y of [6, 210]) ctx.fillRect(x, y, 24, 24);
  }
  clear();
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.x) * 900) / r.width,
      ((e.clientY - r.y) * 240) / r.height,
    ];
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(...point(e));
    observations.add("Input observed: " + e.pointerType);
    msg.textContent = "Input observed · " + e.pointerType;
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      ctx.strokeStyle = "#ffe988";
      ctx.lineWidth = 4;
      ctx.lineTo(...point(e));
      ctx.stroke();
    }
  };
  panel.onclick = async (e) => {
    try {
      switch (e.target.dataset.action) {
        case "clear":
          clear();
          break;
        case "audio": {
          const a = new AudioContext();
          await a.resume();
          const tone = a.createOscillator(),
            gain = a.createGain();
          gain.gain.value = 0.04;
          tone.connect(gain).connect(a.destination);
          tone.start();
          tone.stop(a.currentTime + 0.5);
          tone.onended = () => a.close();
          observations.add("Tone requested. Confirm audibility manually.");
          msg.textContent = "Record whether the tone was audible.";
          break;
        }
        case "full":
          if (document.fullscreenElement) await document.exitFullscreen();
          else {
            await panel.requestFullscreen();
            observations.add("Full screen entered. Check all four corners.");
          }
          break;
        case "report": {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob(
              [
                JSON.stringify(
                  {
                    date: new Date().toISOString(),
                    screen: screen(),
                    observed: [...observations],
                    manual: panel.querySelector("textarea").value,
                  },
                  null,
                  2,
                ),
              ],
              { type: "application/json" },
            ),
          );
          a.download = "classroom-check.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 10000);
          break;
        }
      }
    } catch {
      msg.textContent =
        "Device or browser does not support this test. Record it as unverified.";
    }
  };
}
