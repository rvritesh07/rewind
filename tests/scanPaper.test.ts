// The scanner's checks (lib/scan/paper): a paper is told from other things in view, and a scanned page is turned
// upright and levelled. Pages here are drawn: lines of "print" starting at an even left margin. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { align } from "../lib/scan/aligner";
import { paperLike, sigDiff, uprightOf } from "../lib/scan/paper";
import { levelPixels, rotatePixels, type Img } from "../lib/scan/image-core";
import type { Q4 } from "../lib/scan/detect-core";

function page(w = 600, h = 820): Img {
  const d = new Uint8ClampedArray(w * h * 4).fill(250);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let line = 0; line < 22; line++) {
    const y0 = 60 + line * 32, len = 180 + Math.floor(rnd() * 320);
    for (let y = y0; y < y0 + 9; y++) for (let x = 60; x < 60 + len; x++) { const o = (y * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = 30; }
  }
  return { data: d, width: w, height: h };
}

test("an upright page stays as it is", () => {
  const u = uprightOf(page()); assert.equal(u.quarter, 0); assert.equal(u.angle, 0);
});
test("upside down and sideways pages are turned upright", () => {
  assert.equal(uprightOf(rotatePixels(page(), 2)).quarter, 2);
  assert.equal(uprightOf(rotatePixels(page(), 1)).quarter, 3); // turned a quarter clockwise: three more quarters bring it back
  assert.equal(uprightOf(rotatePixels(page(), 3)).quarter, 1);
});
test("a slightly tilted page is levelled", () => {
  const u = uprightOf(levelPixels(page(), 5));
  assert.equal(u.quarter, 0); assert.ok(Math.abs(u.angle + 5) <= 1, String(u.angle));
});

function frame(paint: "paper" | "red" | "blank"): Img {
  const W = 256, H = 192, d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, inside = x > 70 && x < 186 && y > 12 && y < 180;
    let r = 70, g = 60, b = 50; // a wooden table
    if (inside) { r = g = b = 235; if (paint === "red") { r = 220; g = 30; b = 40; } if (paint === "paper" && (y % 14) < 3 && x < 160) r = g = b = 40; }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  return { data: d, width: W, height: H };
}
const Q: Q4 = [{ x: 70 / 256, y: 12 / 192 }, { x: 186 / 256, y: 12 / 192 }, { x: 186 / 256, y: 180 / 192 }, { x: 70 / 256, y: 180 / 192 }];

test("a printed sheet counts as a paper; a red card or a blank sheet does not", () => {
  assert.equal(paperLike(frame("paper"), Q).ok, true);
  assert.equal(paperLike(frame("red"), Q).ok, false);
  assert.equal(paperLike(frame("blank"), Q).ok, false);
});
test("the same page twice looks the same; a different page doesn't", () => {
  const a = paperLike(frame("paper"), Q).sig, b = paperLike(frame("paper"), Q).sig, c = paperLike(frame("blank"), Q).sig;
  assert.ok(sigDiff(a, b) < 0.01); assert.ok(sigDiff(a, c) > 0.05);
});
test("an upside-down page that is also tilted is levelled and turned", () => {
  const u = uprightOf(levelPixels(rotatePixels(page(), 2), 4));
  assert.equal(u.quarter, 2); assert.ok(Math.abs(u.angle + 4) <= 1, String(u.angle));
});

// The corner model (lib/scan/aligner), run for real: a page on a desk in warm, dim room light is found where it is,
// also when it runs off the view, and a bare desk has no page on it. (The old edge finder outlined desks and missed these.)
test("the corner model finds a page in warm, dim light and none on a bare desk", async () => {
  const ort = await import("onnxruntime-web/wasm"); ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(readFileSync("public/models/docaligner/lcnet100_256_half.onnx"));
  const look = (img: Img) => align(img, async () => ({ ort, s }));
  const scene = (box: number[] | null): Img => {
    const W = 256, H = 341, d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4, on = !!box && x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
      const row = box ? Math.floor((y - box[1]) / 7) : 0; // lines of words, ending raggedly
      const ink = on && box && (y - box[1]) % 7 < 2 && row > 2 && y < box[3] - 14 && x > box[0] + 16 && x < box[2] - 16 - ((row * 37) % 50) && (x * 5 + row * 3) % 23 > 5;
      const l = on ? (ink ? 85 : 150) : 45 + 5 * Math.sin(x / 9 + Math.sin(y / 30));
      d[o] = l; d[o + 1] = l * 0.84; d[o + 2] = l * 0.62; d[o + 3] = 255;
    }
    return { data: d, width: W, height: H };
  };
  assert.equal(await look(scene(null)), null);
  for (const box of [[50, 50, 206, 280], [40, 40, 252, 330]]) {
    const f = await look(scene(box)); assert.ok(f, `no page at ${box}`);
    f.quad.forEach((p, i) => { assert.ok(Math.abs(p.x * 256 - box[i === 0 || i === 3 ? 0 : 2]) < 6 && Math.abs(p.y * 341 - box[i < 2 ? 1 : 3]) < 8, JSON.stringify(f.quad)); });
  }
});
