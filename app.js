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
  $("save").hidden = true;
  $("save").removeAttribute("href");
  if (download) URL.revokeObjectURL(download);
  download = null;
  lock(false);
  statusText(
    "Drag to rotate. Scroll to zoom. New images are cropped to 4:5 and processed on this device.",
  );
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
  seconds = +e.target.value;
  frame(seconds);
  updateControls();
};
$("orbit").onclick = () => {
  orbit();
  free.heat = 0;
  frame(0, free);
};
$("depth").onclick = () => {
  orbit();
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
  if (busy) return;
  e.preventDefault();
  orbit();
  free.range = Math.max(0.88, Math.min(4, free.range + e.deltaY * 0.002));
  frame(0, free);
};
screenCanvas.onkeydown = (e) => {
  if (busy) return;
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
    await processImage(await imageFrom(url));
  } catch {
    statusText("Choose a JPEG, PNG, WebP or AVIF image.");
  } finally {
    URL.revokeObjectURL(url);
  }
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
