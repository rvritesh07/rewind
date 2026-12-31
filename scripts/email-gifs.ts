// Turns the app's hand-drawn, moving doodles into GIFs for the emails (inboxes don't run CSS): public/email/d/<name>.gif.
// Run after changing a drawing: npx tsx scripts/email-gifs.ts [name …]   Needs Playwright's Chromium, ffmpeg and gifsicle.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { ink, type Doodle } from "../lib/doodle";
import * as doodles from "../lib/doodles";
import * as scenes from "../lib/scenes";
import * as mail from "../lib/mailScenes";
import * as situations from "../lib/situations";
import { ART } from "../lib/emailArt";
const { chromium } = createRequire(__filename)(process.env.PLAYWRIGHT || "playwright");

const all = { ...doodles, ...scenes, ...mail, ...Object.fromEntries(Object.entries(situations).map(([k, d]) => [`s-${k}`, d])) } as Record<string, Doodle>;
const css = ["components/doodle.css", "components/scene.css", "scripts/email-gifs.css"].map((f) => readFileSync(f, "utf8")).join("\n");
const STEP = 160, SCALE = 1.5; // one frame per shake of the pen; 900 pixels wide for a 600-wide email
// small things in the empty sides, different for each email: papers, stars, squiggles
const bits = (name: string): Doodle => {
  let s = 7; for (const c of name) s = (s * 33 + c.charCodeAt(0)) % 9973;
  const r = () => (s = (s * 7919 + 13) % 9973) / 9973;
  return [60, 128, 472, 540].flatMap((x0, i) => { const x = x0 + r() * 24 - 12, y = [58, 150, 66, 158][i] + r() * 40 - 20, k = Math.floor(r() * 4), p = (a: number, b: number) => `${(x + a).toFixed(1)},${(y + b).toFixed(1)}`;
    return k === 0 ? [`wkZ ${p(-15, -18)} ${p(13, -21)} ${p(17, 17)} ${p(-11, 21)}`, `tL ${p(-7, -9)} ${p(8, -11)}`, `tL ${p(-6, 0)} ${p(10, -2)}`, `tL ${p(-5, 9)} ${p(5, 8)}`]
      : k === 1 ? [`kL ${p(0, -13)} ${p(0, 13)}`, `kL ${p(-13, 0)} ${p(13, 0)}`, `tL ${p(-8, -8)} ${p(8, 8)}`, `tL ${p(8, -8)} ${p(-8, 8)}`]
      : k === 2 ? [`tS ${p(-26, 4)} ${p(-15, -7)} ${p(-4, 5)} ${p(8, -6)} ${p(20, 5)}`] : [`wykO ${p(0, 0)} 9,9`]; });
};

async function main() {
const only = process.argv.slice(2), browser = await chromium.launch(); mkdirSync("public/email/d", { recursive: true });
for (const [file, a] of Object.entries(ART)) {
  if (only.length && !only.includes(file)) continue;
  const wide = a.draw === "party", size = a.size || 224, h = wide ? 300 : 250, ground = "tS 30,232 160,235 300,232 450,235 572,232";
  const page = await browser.newPage({ viewport: { width: 600, height: h }, deviceScaleFactor: wide ? 1.3 : SCALE });
  await page.setContent(`<style>:root{--ink:#16181D;--surface:#FFF;--dd-y:${a.paint || "#FFD43B"}}*{animation-play-state:paused}body{margin:0;background:${a.bg}}svg{position:absolute;margin:0!important}${css}</style>`
    + (wide ? `<svg class="dd dd-party" viewBox="0 0 600 300" width="600" height="300" style="left:0;top:0">${ink(all.party)}</svg>`
      : `<svg class="dd still" viewBox="0 0 600 250" width="600" height="250" style="left:0;top:0">${ink([ground, ...bits(file)])}</svg><svg class="dd dd-${a.draw}" viewBox="0 0 200 200" width="${size}" height="${size}" style="left:${300 - size / 2}px;top:${240 - size}px">${ink(all[a.draw])}</svg>`));
  const dur = await page.evaluate(() => Math.max(...document.getAnimations().map((x) => Number(x.effect!.getComputedTiming().duration) * (x.effect!.getTiming().direction === "normal" ? 1 : 2))));
  const n = Math.max(9, Math.min(36, Math.round(dur / STEP / 3) * 3)), dir = `/tmp/gif-${file}`; mkdirSync(dir, { recursive: true });
  for (let i = 0; i < n; i++) { // starts at its best moment: some inboxes only ever show the first frame
    await page.evaluate((t: number) => document.getAnimations().forEach((x) => { x.currentTime = t; }), i * STEP + (a.from || 0) * dur + 1);
    await page.screenshot({ path: `${dir}/${String(i).padStart(3, "0")}.png` });
  }
  const out = `public/email/d/${file}.gif`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(1000 / STEP), "-i", `${dir}/%03d.png`, "-vf", `split[a][b];[a]palettegen=max_colors=${wide ? 7 : 12}:reserve_transparent=0:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, "-loop", "0", out]);
  execFileSync("gifsicle", ["-b", "-O3", `--lossy=${wide ? 80 : 30}`, out]);
  rmSync(dir, { recursive: true }); await page.close(); console.log(file, n, "frames", Math.round(statSync(out).size / 1024), "KB");
}
await browser.close();
}
void main();
