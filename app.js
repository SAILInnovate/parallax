"use strict";
const $ = (id) => document.getElementById(id),
  screenCanvas = $("screen");
ctx = screenCanvas.getContext("2d", { alpha: false });
let animationId,
  started,
  playing = false,
  free = null,
  seconds = 0,
  recording = false,
  busy = true,
  stream,
  download,
  sourceDemo,
  depthDemo;
const statusText = (s) => ($("status").textContent = s);
let mode = "orbit",
  seed = -1,
  pending;
const matte = layer(mw, mh),
  alphaContext = matte.getContext("2d");
const rgbaMask = alphaContext.createImageData(mw, mh),
  cutout = layer(),
  cutContext = cutout.getContext("2d");
const board = layer(64, 64),
  squares = board.getContext("2d");
squares.fillStyle = "#272727";
squares.fillRect(0, 0, 64, 64);
squares.fillStyle = "#363636";
squares.fillRect(0, 0, 32, 32);
squares.fillRect(32, 32, 32, 32);
const backdrop = ctx.createPattern(board, "repeat");
function setMode(id) {
  mode = id;
  for (let name of ["cut", "orbit", "depth"])
    $(name).setAttribute("aria-pressed", String(name === id));
  $("tools").hidden = id !== "cut";
  $("legend").hidden = id !== "depth";
  $("transport").hidden = $("videoTools").hidden = id === "cut";
  screenCanvas.classList.toggle("selecting", id === "cut");
  screenCanvas.setAttribute(
    "aria-label",
    id === "cut"
      ? "Click to keep a connected region in the selected range."
      : "Point cloud. Drag or use the arrow keys to rotate. Scroll to zoom.",
  );
  if (id === "orbit")
    statusText(
      "Drag to rotate. Scroll to zoom. Try Cutout to separate layers by depth.",
    );
  if (id === "depth")
    statusText(
      "Estimated depth within this image. Colours show relative positions, not metres.",
    );
}
function resetSelection() {
  $("low").value = 0;
  $("high").value = 100;
  seed = -1;
}
function showCutout() {
  const lo = +$("low").value,
    hi = +$("high").value;
  $("band").textContent = lo + " – " + hi;
  $("sliders").style.setProperty("--lo", lo + "%");
  $("sliders").style.setProperty("--hi", hi + "%");
  $("low").style.zIndex = hi > 95 ? "0" : "1";
  $("high").style.zIndex = lo < 5 ? "1" : "0";
  if (seed >= 0 && (D[seed] * 100 < lo * 65535 || D[seed] * 100 > hi * 65535))
    seed = -1;
  const { alpha, count } = selectPixels(D, mw, lo, hi, seed);
  $("kept").textContent = ((100 * count) / n).toFixed(1) + "% kept";
  $("mask").disabled = $("export").disabled = count === 0;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    rgbaMask.data[k] = rgbaMask.data[k + 1] = rgbaMask.data[k + 2] = 255;
    rgbaMask.data[k + 3] = alpha[i];
  }
  alphaContext.putImageData(rgbaMask, 0, 0);
  cutContext.clearRect(0, 0, W, H);
  cutContext.drawImage(source, 0, 0, W, H);
  cutContext.globalCompositeOperation = "destination-in";
  cutContext.drawImage(matte, 0, 0, W, H);
  cutContext.globalCompositeOperation = "source-over";
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(cutout, 0, 0);
  statusText(
    !count
      ? "No samples in this range. Widen it or press Clear."
      : seed >= 0
        ? "Selected one region. Tap it again to restore the full range."
        : "Move the handles, then tap a region to keep it. Scores apply only to this image.",
  );
}
function chooseRegion(e) {
  const r = screenCanvas.getBoundingClientRect();
  const i =
    Math.min(mw - 1, Math.floor(((e.clientX - r.x) * mw) / r.width)) +
    mw * Math.min(mh - 1, Math.floor(((e.clientY - r.y) * mh) / r.height));
  const score = (D[i] * 100) / 65535;
  if (score < +$("low").value || score > +$("high").value) {
    statusText(
      "That point is outside the selected range. Widen the range to include it.",
    );
    return;
  }
  seed = seed >= 0 && rgbaMask.data[4 * i + 3] ? -1 : i;
  showCutout();
  statusText(
    "Relative depth here: " +
      score.toFixed(1) +
      " out of 100. " +
      (seed >= 0
        ? "One region selected. Tap again to undo."
        : "Showing the full selection."),
  );
}
$("low").oninput = () => {
  $("low").value = Math.min(+$("low").value, +$("high").value - 1);
  showCutout();
};
$("high").oninput = () => {
  $("high").value = Math.max(+$("high").value, +$("low").value + 1);
  showCutout();
};
$("cut").onclick = () => {
  pause();
  setMode("cut");
  showCutout();
};
$("clear").onclick = () => {
  resetSelection();
  showCutout();
};
function exportLayer(binary) {
  let canvas = cutout;
  if (binary) {
    canvas = layer();
    const c = canvas.getContext("2d");
    c.fillStyle = "#000";
    c.fillRect(0, 0, W, H);
    c.imageSmoothingEnabled = false;
    c.drawImage(matte, 0, 0, W, H);
  }
  canvas.toBlob((blob) => {
    if (!blob) {
      statusText("PNG export failed. Try again.");
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = binary ? "Parallax-mask.png" : "Parallax-cutout.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    statusText(
      binary ? "Saved a black and white mask." : "Saved a transparent PNG.",
    );
  }, "image/png");
}
$("export").onclick = () => exportLayer(false);
$("mask").onclick = () => exportLayer(true);

function lock(value) {
  busy = value;
  for (const b of document.querySelectorAll("main button,main input"))
    b.disabled = value;
}
function updateControls() {
  $("seek").value = seconds;
  $("time").value = "0:" + String(Math.floor(seconds)).padStart(2, "0");
  $("play").textContent = playing ? "Pause" : "Play";
}
function pause() {
  cancelAnimationFrame(animationId);
  playing = false;
  updateControls();
}
function animate(now) {
  if (!playing) return;
  seconds = Math.max(0, Math.min(duration, (now - started) / 1000));
  frame(seconds);
  updateControls();
  if (seconds < duration) animationId = requestAnimationFrame(animate);
  else {
    pause();
    if (recording) recording.stop();
  }
}
function play(t = 0) {
  setMode("orbit");
  free = null;
  seconds = t;
  started = performance.now() - 1000 * t;
  if (!playing) {
    playing = true;
    animationId = requestAnimationFrame(animate);
  }
  updateControls();
}
function ready() {
  resetSelection();
  setMode("orbit");
  $("save").hidden = true;
  $("save").removeAttribute("href");
  if (download) URL.revokeObjectURL(download);
  download = null;
  lock(false);

  if (!example) {
    pause();
    seconds = 0;
    free = { yaw: 0, pitch: 0, range: 1.05, heat: 0 };
    frame(0, free);
    updateControls();
  } else if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    pause();
    free = null;
    seconds = 0;
    frame(0);
    updateControls();
  } else play();
}
function orbit() {
  pause();
  if (!free) free = { yaw: -0.28, pitch: -0.12, range: 1.34, heat: 0 };
}
function rotate(dx, dy) {
  orbit();
  free.yaw += dx;
  free.pitch = Math.max(-1.5, Math.min(1.5, free.pitch + dy));
  frame(0, free);
}
$("play").onclick = () =>
  playing ? pause() : play(free || seconds >= duration ? 0 : seconds);
$("seek").oninput = (e) => {
  pause();
  free = null;
  setMode("orbit");
  seconds = +e.target.value;
  frame(seconds);
  updateControls();
};
$("orbit").onclick = () => {
  orbit();
  setMode("orbit");
  free.heat = 0;
  frame(0, free);
};
$("depth").onclick = () => {
  orbit();
  setMode("depth");
  free.heat = 1;
  frame(0, free);
};
$("reset").onclick = () => {
  pause();
  setup(sourceDemo, depthDemo);
  ready();
};
let drag;
screenCanvas.onpointerdown = (e) => {
  if (busy) return;
  if (mode === "cut") {
    chooseRegion(e);
    return;
  }
  screenCanvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY];
};
screenCanvas.onlostpointercapture = () => (drag = null);
screenCanvas.onpointermove = (e) => {
  if (!drag || busy) return;
  rotate((e.clientX - drag[0]) * 0.007, (e.clientY - drag[1]) * 0.007);
  drag = [e.clientX, e.clientY];
};
screenCanvas.onwheel = (e) => {
  if (busy || mode === "cut") return;
  e.preventDefault();
  orbit();
  free.range = Math.max(0.88, Math.min(4, free.range + e.deltaY * 0.002));
  frame(0, free);
};
screenCanvas.onkeydown = (e) => {
  if (busy || mode === "cut") return;
  const delta = {
    ArrowLeft: [-0.08, 0],
    ArrowRight: [0.08, 0],
    ArrowUp: [0, -0.08],
    ArrowDown: [0, 0.08],
  }[e.key];
  if (delta) {
    e.preventDefault();
    rotate(...delta);
  }
};
async function asset(name) {
  const response = await fetch("assets/" + name);
  if (!response.ok) throw Error("Could not load " + name);
  return new Uint8Array(await response.arrayBuffer());
}
async function imageFrom(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
async function processImage(img) {
  pause();
  lock(true);
  setMode("orbit");
  statusText(
    "Estimating depth on your device. The first run may take a moment…",
  );
  try {
    const w = img.videoWidth || img.width,
      h = img.videoHeight || img.height;
    if (!w || !h) throw Error("Empty input");
    let c = layer(),
      cw = Math.min(w, h * 0.8),
      ch = cw * 1.25;
    c.getContext("2d").drawImage(
      img,
      (w - cw) / 2,
      (h - ch) / 2,
      cw,
      ch,
      0,
      0,
      W,
      H,
    );
    ctx.drawImage(c, 0, 0);
    fade(1070, 280, "#0000", "#000c");
    txt("Estimating depth…", 540, 1236, 51, "#fff", "center");
    const model = await asset("depth.onnx");
    ort.env.wasm.wasmPaths = new URL("vendor/", location.href).href;
    const depth = await estimate(ort, model, sample(c));
    setup(c, depth, false);
    ready();
  } catch (e) {
    console.error(e);
    lock(false);
    frame(seconds, free);
    statusText(
      "Could not estimate depth. Try a different photo in a recent browser.",
    );
  }
}
$("upload").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  let file = e.target.files[0];
  if (!file) return;
  let url = URL.createObjectURL(file);
  e.target.value = "";
  try {
    pending = await imageFrom(url);
    pause();
    $("filename").textContent = file.name;
    const crop = $("preview"),
      w = Math.min(pending.width, pending.height * 0.8),
      h = w * 1.25;
    crop.getContext("2d").clearRect(0, 0, crop.width, crop.height);
    crop
      .getContext("2d")
      .drawImage(
        pending,
        (pending.width - w) / 2,
        (pending.height - h) / 2,
        w,
        h,
        0,
        0,
        crop.width,
        crop.height,
      );
    $("confirm").showModal();
  } catch {
    statusText("Choose a JPEG, PNG, WebP or AVIF image.");
  } finally {
    URL.revokeObjectURL(url);
  }
};
$("confirm").onclose = () => (pending = null);
$("back").onclick = () => $("confirm").close();
$("estimate").onclick = () => {
  const img = pending;
  $("confirm").close();
  processImage(img);
};
function closeCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  $("video").srcObject = null;
}
$("capture").onclose = closeCamera;
window.addEventListener("pagehide", closeCamera);
$("camera").onclick = async () => {
  pause();
  lock(true);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
    $("video").srcObject = stream;
    $("shoot").disabled = true;
    $("capture").showModal();
    await $("video").play();
    $("shoot").disabled = false;
  } catch {
    closeCamera();
    $("capture").close();
    statusText("Camera unavailable. You can still choose an image.");
  } finally {
    lock(false);
  }
};
$("cancel").onclick = () => $("capture").close();
$("shoot").onclick = () => {
  processImage($("video"));
  $("capture").close();
  closeCamera();
};
$("record").onclick = () => {
  let videoStream;
  try {
    const mime = [
      "video/mp4;codecs=avc1.42E028",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm",
    ].find((s) => MediaRecorder.isTypeSupported(s));
    if (!mime) throw Error("Unsupported recorder");
    pause();
    lock(true);
    $("save").hidden = true;
    frame(0);
    videoStream = screenCanvas.captureStream(30);
    const writer = new MediaRecorder(videoStream, {
        mimeType: mime,
        videoBitsPerSecond: 18000000,
      }),
      chunks = [];
    writer.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    writer.onerror = () => {
      recording = false;
      lock(false);
      statusText("Recording failed. Try another browser.");
    };
    writer.onstop = () => {
      videoStream.getTracks().forEach((t) => t.stop());
      lock(false);
      recording = false;
      if (!chunks.length) {
        statusText("Recording failed. Try another browser.");
        return;
      }
      if (download) URL.revokeObjectURL(download);
      download = URL.createObjectURL(new Blob(chunks, { type: mime }));
      $("save").href = download;
      $("save").download =
        "Parallax." + (mime.includes("mp4") ? "mp4" : "webm");
      $("save").hidden = false;
      statusText("Your clip is ready. Save it before closing this tab.");
    };
    writer.start();
    recording = writer;
    statusText("Recording… Keep this tab visible for 16 seconds.");
    play();
  } catch {
    videoStream?.getTracks().forEach((t) => t.stop());
    recording = false;
    lock(false);
    statusText("Recording is unavailable. Try a recent Chromium browser.");
  }
};
async function init() {
  lock(true);
  [logo, sourceDemo, depthDemo] = await Promise.all([
    imageFrom("assets/sail.png"),
    imageFrom("assets/robot.png"),
    asset("map.bin").then((b) => new Uint16Array(b.buffer)),
  ]);
  setup(sourceDemo, depthDemo);
  ready();
}
init().catch((e) => {
  statusText(
    "Open the project through a local server as described in the README.",
  );
  console.error(e);
});
