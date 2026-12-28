// Reads new and changed articles aloud (scripts/voice.py, a free open voice) and keeps each recording with our files, for
// the Listen button. Articles that wait for their day are done ahead of it. Runs in voice.yml.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/voice.ts
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { saveVoice, sameVoice, unread } from "../lib/blog";
import { spoken } from "../lib/blogSay";
import { r2Put } from "../lib/r2";

const VOICE = "af_heart"; // the others: huggingface.co/hexgrad/Kokoro-82M VOICES.md. A new one here records every article again as it next changes
const dir = mkdtempSync(`${tmpdir()}/voice-`);
async function main() {
  let failed = 0;
  for (const p of await unread()) {
    try {
      const said = JSON.stringify(spoken(p)), hash = createHash("sha256").update(VOICE + said).digest("hex");
      if (hash === p.was) { await sameVoice(p.slug, p.updated_at); console.log("same words:", p.title); continue; }
      const [json, wav, mp3] = ["said.json", "said.wav", "said.mp3"].map((f) => `${dir}/${f}`); writeFileSync(json, said);
      execFileSync("python", ["scripts/voice.py", json, wav, VOICE], { stdio: ["ignore", "ignore", "inherit"] });
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "24000", "-ac", "1", "-b:a", "56k", mp3]);
      const secs = Math.round(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3]))); const path = `r2/voice/${randomUUID()}.mp3`;
      await r2Put(path, new Uint8Array(readFileSync(mp3)), "audio/mpeg"); await saveVoice(p.slug, { path, secs, hash, at: p.updated_at }); // the article's own time: a change made meanwhile is still picked up
      console.log(`recorded ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}:`, p.title);
    } catch (e) { failed++; console.error("failed:", p.title, (e as Error).message); }
  }
  if (failed) process.exit(1);
}
main().catch((e) => { console.error((e as Error).message); process.exit(1); });
