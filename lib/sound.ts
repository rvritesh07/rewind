// Rewind's few sounds, only for moments that confirm something the student did (public/sfx: Kenney CC0 and Mixkit's
// free licence, mono AAC, ~45 KB in all, each fetched the first time it plays). The menu's "Sounds" switch turns them
// off on this device. iPhones on silent stay silent: the page's audio is "ambient" (Safari 17+).
export type Sfx = "save" | "ok" | "wrong" | "reply" | "shutter" | "plus" | "micOn" | "micOff";
const KEY = "rw_sound";
let ctx: AudioContext | null = null;
const bufs = new Map<Sfx, Promise<AudioBuffer | null>>();

export const soundOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
export const setSound = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch { /* private mode */ } };

function ac() {
  if (!ctx) {
    try { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = "ambient"; ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {}); // browsers start it only after a tap
  return ctx;
}

// the mic's pair, made here rather than from a file: two soft sine notes, rising when it starts listening, falling when it stops
function chime(c: AudioContext, up: boolean) {
  const t = c.currentTime;
  (up ? [587.33, 880] : [880, 587.33]).forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), s = t + i * 0.075;
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.09, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.2);
    o.connect(g).connect(c.destination); o.start(s); o.stop(s + 0.22);
  });
}

// A light tap on phones that vibrate, for the moments that already make a sound (even with sounds off). Revi's replies
// and the scanner's shutter (Scanner buzzes itself) don't: those come too often to feel like anything.
const BUZZ: Partial<Record<Sfx, number | number[]>> = { save: 10, ok: 15, wrong: [30, 40, 30], plus: [20, 60, 20], micOn: 10, micOff: 10 };
export const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not supported (iPhone Safari) */ } };

export function sfx(name: Sfx, vol = 0.35) {
  if (typeof window === "undefined" || document.hidden) return;
  if (BUZZ[name]) buzz(BUZZ[name]!);
  if (!soundOn()) return;
  const c = ac(); if (!c) return;
  if (name === "micOn" || name === "micOff") return chime(c, name === "micOn");
  let b = bufs.get(name);
  // shortcut: the first play of each sound waits for its fetch (~5 KB); preload on first tap if that lag shows
  if (!b) bufs.set(name, (b = fetch(`/sfx/${name}.m4a`).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).catch(() => null)));
  void b.then((buf) => {
    if (!buf) return;
    const s = c.createBufferSource(), g = c.createGain(); g.gain.value = vol; s.buffer = buf;
    s.connect(g).connect(c.destination); s.start();
  });
}
