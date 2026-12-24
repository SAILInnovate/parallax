// Run with Node.js from the repository root. No third-party dependencies.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const model = fs.readFileSync("assets/depth.onnx");
assert.equal(
  createHash("sha256").update(model).digest("hex"),
  "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
);
const bytes = fs.readFileSync("assets/map.bin");
assert.equal(bytes.length, 518 * 644 * 2);
const depth = new Uint16Array(
  bytes.buffer,
  bytes.byteOffset,
  bytes.byteLength / 2,
);
const canvas = {
  getContext() {
    return {
      createImageData(w, h) {
        return { data: new Uint8ClampedArray(w * h * 4) };
      },
      drawImage() {},
      getImageData() {
        return { data: new Uint8Array(depth.length * 4).fill(110) };
      },
      putImageData() {},
    };
  },
};
vm.runInNewContext(
  ["infer.js", "cloud.js"].map((p) => fs.readFileSync(p, "utf8")).join("\n") +
    `
setup(canvas,depth);
assert.equal(n,333592);
assert.ok(depth[600*mw+180]>depth[300*mw+180]);
assert.ok(depth[300*mw+180]>depth[80*mw+180]);
for(let i=0;i<n;i+=97){
 const z=Z[i]+1;
 assert.ok(z>0);
 assert.ok(Math.abs((X[i]/z+.5)*mw-(i%mw+.5))<.001);
 assert.ok(Math.abs((Y[i]/z/1.25+.5)*mh-((i/mw|0)+.5))<.001);
}
renderCloud(0,0,1);
const front=rgba.slice();
renderCloud(.68,-.12,1.55);
assert.ok(rgba.some((v,i)=>v!==front[i]));
assert.ok(rgba.includes(0xff0d0804));
`,
  { assert, depth, canvas, createCanvas: () => canvas },
);
console.log("Verified weights, sample depth, projection and rotation.");
const select = vm.runInNewContext(
  fs.readFileSync("cutout.js", "utf8") + "\nselectPixels",
);
const test = Uint16Array.of(65535, 0, 30000, 30000, 0, 32000, 0, 0, 31000);
assert.equal(select(test, 3, 0, 100).count, 9);
assert.equal(select(test, 3, 30, 60).count, 4);
assert.equal(select(test, 3, 30, 60, 2).count, 3);
assert.equal(select(test, 3, 30, 60, 3).count, 1);
assert.equal(select(test, 3, 30, 60, 0).count, 0);
console.log("Verified range and connected regions.");
