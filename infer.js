const mw = 518,
  mh = 644;
async function estimate(ort, bytes, input) {
  ort.env.wasm.numThreads = 1;
  const sess = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
  });
  const plane = mw * mh,
    tensor = new Float32Array(plane * 3),
    std = [0.229, 0.224, 0.225],
    mean = [0.485, 0.456, 0.406];
  for (let i = 0; i < plane; i++)
    for (let j = 0; j < 3; j++)
      tensor[plane * j + i] = (input[i * 4 + j] / 255 - mean[j]) / std[j];
  let out = await sess.run({
    [sess.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, mh, mw]),
  });
  let result = out[sess.outputNames[0]];
  if (result.data.length !== plane) throw new Error("Unexpected output size");
  let data = result.data.slice();
  await sess.release();
  let ordered = data.slice().sort(),
    a = ordered[Math.floor(plane * 0.003)],
    b = ordered[Math.floor(plane * 0.997)];
  if (!(b > a)) throw Error("Insufficient depth variation. Try another scene.");
  return Uint16Array.from(data, (x) =>
    Math.round(65535 * Math.min(1, Math.max(0, (x - a) / (b - a)))),
  );
}
