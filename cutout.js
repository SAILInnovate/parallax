// Scores increase toward the camera. The endpoints are specific to this image.
function selectPixels(depth, width, lo, hi, seed = -1) {
  const total = depth.length,
    low = (lo * 65535) / 100,
    high = (hi * 65535) / 100;
  const valid = new Uint8Array(total);
  let count = 0;
  for (let i = 0; i < total; i++) {
    if (depth[i] >= low && depth[i] <= high) {
      valid[i] = 255;
      count++;
    }
  }
  if (seed < 0) return { alpha: valid, count };
  // Keep the four-connected region under the user's click. Never join across row edges.
  const alpha = new Uint8Array(total),
    queue = new Int32Array(total);
  let head = 0,
    tail = 0;
  function add(i) {
    if (valid[i] && !alpha[i]) {
      alpha[i] = 255;
      queue[tail++] = i;
    }
  }
  add(seed);
  while (head < tail) {
    const i = queue[head++];
    if (i % width) add(i - 1);
    if (i % width < width - 1) add(i + 1);
    if (i >= width) add(i - width);
    if (i + width < total) add(i + width);
  }
  return { alpha, count: tail };
}
