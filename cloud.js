const W = 1080,
  H = 1350,
  pi = Math.PI,
  n = mw * mh;
const clamp = (x) => Math.min(1, Math.max(0, x)),
  smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
  ramp = (t, a, b) => smooth((t - a) / (b - a));
const layer = (w = W, h = H) => {
  let el =
    typeof document === "undefined"
      ? createCanvas(w, h)
      : document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
};
function sample(img, w = mw, h = mh) {
  let c = layer(w, h),
    g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}
const paint = layer(),
  g = paint.getContext("2d"),
  pixels = g.createImageData(W, H),
  rgba = new Uint32Array(pixels.data.buffer),
  depthBuffer = new Float32Array(W * H);
let X = new Float32Array(n),
  Y = new Float32Array(n),
  Z = new Float32Array(n),
  colors = new Uint32Array(n),
  heights = new Uint32Array(n),
  D,
  source,
  example = true;
const rgb = (r, g, b) =>
  (255 << 24) |
  (Math.min(255, b) << 16) |
  (Math.min(255, g) << 8) |
  Math.min(255, r);
function setup(img, depth, demo = true) {
  source = img;
  D = depth;
  example = demo;
  let data = sample(img);
  for (let i = 0; i < n; i++) {
    let u = ((i % mw) + 0.5) / mw - 0.5,
      v = (((i / mw) | 0) + 0.5) / mh - 0.5,
      d = D[i] / 65535;
    // Pinhole back-projection. Relative inverse depth mapped to a compact display volume.
    let z = 0.56 / (0.25 + d);
    X[i] = u * z;
    Y[i] = v * z * 1.25;
    Z[i] = z - 1;
    let r = data[i * 4],
      b = data[i * 4 + 2],
      a = data[i * 4 + 1],
      l = (r * 0.26 + a * 0.59 + b * 0.15) / 255;
    let light = 0.14 + 1.6 * l ** 0.86;
    let hot = clamp((r - a - 23) / 45) * clamp((r - b - 30) / 63);
    let c = light * (1 - hot);
    colors[i] = rgb(
      c * 152 + hot * (r * 1.32 + 65),
      c * 215 + hot * (a * 1.22 + 24),
      c * 254 + hot * (b * 0.85 + 7),
    );
    let f = 0.33 + 1.11 * Math.sqrt(l),
      h = smooth((d - 0.16) * 3.2);
    heights[i] = rgb(
      f * (52 + 208 * h),
      f * (104 + 111 * Math.sin(d * 4.1)),
      f * (255 - 197 * h),
    );
  }
}
// Rotate the XYZ samples in 3D, then project with a depth test. Empty space is never filled.
function renderCloud(
  yaw,
  pitch,
  range,
  heat = 0,
  pulse = -1,
  spacing = 1,
  shift = 0,
) {
  rgba.fill(0xff0d0804);
  depthBuffer.fill(100);
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw),
    cb = Math.cos(pitch),
    sb = Math.sin(pitch);
  for (let i = 0; i < n; i += spacing) {
    let x = X[i],
      y = Y[i],
      z = Z[i],
      xx = x * ca + z * sa,
      zz = z * ca - x * sa,
      yy = y * cb + zz * sb,
      dep = zz * cb - y * sb + range;
    if (dep < 0.12) continue;
    let f = 1080 / dep,
      u = (540 + shift + xx * f + ((i * 11731) % 101) * 0.009) | 0,
      v = (675 + yy * f + ((i * 677) % 83) * 0.011) | 0;
    if (u < 1 || u >= W - 2 || v < 1 || v >= H - 2) continue;
    let j = v * W + u;
    if (depthBuffer[j] < dep) continue;
    let c = colors[i];
    if (heat > 0) {
      let a = heights[i];
      c =
        heat >= 1
          ? a
          : rgb(
              (c & 255) * (1 - heat) + (a & 255) * heat,
              ((c >> 8) & 255) * (1 - heat) + ((a >> 8) & 255) * heat,
              ((c >> 16) & 255) * (1 - heat) + ((a >> 16) & 255) * heat,
            );
    }
    let flash = Math.abs(pulse - D[i] / 65535);
    if (flash < 0.016) c = flash < 0.005 ? 0xffffffff : 0xffffe765;
    rgba[j] = c;
    depthBuffer[j] = dep;
    if (dep < 1.72 || i % 4 === 1 || flash < 0.014) {
      if (depthBuffer[j + 1] > dep) {
        rgba[j + 1] = c;
        depthBuffer[j + 1] = dep;
      }
      if (depthBuffer[j + W] > dep) {
        rgba[j + W] = c;
        depthBuffer[j + W] = dep;
      }
      if (dep < 1.33 || flash < 0.014) {
        rgba[j + W + 1] = c;
        depthBuffer[j + W + 1] = dep;
      }
    }
  }
  g.putImageData(pixels, 0, 0);
}
let ctx;

let logo;
function txt(s, x, y, size, color = "#fff", align = "left", bold = true) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
  ctx.textAlign = align;
  ctx.letterSpacing = (bold ? -0.037 * size : -0.012 * size) + "px";
  ctx.fillText(s, x, y);
  ctx.restore();
}
function rect(x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
}
function fade(y, h, a, b) {
  let grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  rect(0, y, W, h, grad);
}
function captions(t, free) {
  fade(0, 205, "#040506a6", "#04050600");
  ctx.drawImage(logo, 53, 48, 135, (135 * logo.height) / logo.width);
  if (example)
    txt("AI-generated scene", 1017, 84, 28, "#ffffffef", "right", false);
  if (free) return;
  const lines = [
    [0, 2.45, "I rotated a still image."],
    [2.45, 5.65, "333,592 depth estimates."],
    [
      5.65,
      8.0,
      example
        ? "See the gap behind the robot?"
        : "Look for gaps between the points.",
    ],
    [8.0, 10.65, "That part was hidden from view."],
    [10.65, 13.7, "Red is near. Blue is far."],
    [13.7, 16, "I rotated a still image."],
  ];
  const [start, end, line] =
    lines.find(([start, end]) => t >= start && t < end) || lines[0];
  fade(993, 357, "#02040500", "#020405ed");
  ctx.save();
  ctx.globalAlpha =
    (start === 0 ? 1 : ramp(t, start, start + 0.14)) *
    (end === 16 ? 1 : 1 - ramp(t, end - 0.12, end));
  txt(line, 540, 1214, 56, "#fff", "center");
  ctx.restore();
}
const duration = 16;
function frame(t, free) {
  let yaw = 0,
    pitch = 0,
    range = 1,
    heat = 0,
    pulse = -1;
  yaw =
    -0.49 * ramp(t, 1.45, 4.3) -
    0.3 * ramp(t, 4.3, 7.7) +
    1.35 * ramp(t, 7.7, 11.9) -
    0.56 * ramp(t, 11.9, 14.8);
  pitch =
    -0.21 * ramp(t, 1.5, 4.3) -
    0.04 * ramp(t, 4.3, 7.5) +
    0.36 * ramp(t, 7.5, 11.7) -
    0.11 * ramp(t, 11.7, 14.8);
  range =
    1 +
    0.35 * ramp(t, 1.6, 3.6) +
    0.35 * ramp(t, 4.1, 7.4) -
    0.6 * ramp(t, 7.4, 11.6) -
    0.1 * ramp(t, 11.6, 14.8);
  heat = ramp(t, 10.2, 10.9);
  pulse = 1.11 - (t - 10.3) * 0.33;
  if (free) {
    ({ yaw, pitch, range, heat } = free);
    pulse = -1;
  }
  let wipe = free ? 1 : ramp(t, 0.32, 1.95) * (1 - ramp(t, 14.24, 15.79));
  ctx.save();
  if (wipe < 1) ctx.drawImage(source, 0, 0, W, H);
  if (wipe > 0) {
    renderCloud(
      yaw,
      pitch,
      range,
      heat,
      pulse,
      1,
      free ? 0 : 148 * ramp(t, 3, 6) * (1 - ramp(t, 8.2, 10)),
    );
    let y = wipe * H;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, y);
    ctx.clip();
    ctx.drawImage(paint, 0, 0);
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.39;
    ctx.filter = "blur(5px)";
    ctx.drawImage(paint, 0, 0);
    ctx.restore();
    if (wipe < 1) {
      rect(0, y - 1, W, 3, "#ffffff");
    }
  }
  captions(t, free);
  ctx.restore();
}
