// Rewind's few sounds, only for moments that confirm something the student did (public/sfx: one soft family of bell and
// wood tones made by scripts/make-sfx.py, mono AAC, ~75 KB in all, each fetched the first time it plays). The menu's "Sounds" switch turns them
// off on this device. iPhones on silent stay silent: the page's audio is "ambient" (Safari 17+).
export type Sfx = "ok" | "wrong" | "reply" | "plus" | "micOn" | "micOff";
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

// A light tap on phones that vibrate, for the moments that make a sound (even with sounds off). Revi's replies don't:
// they come too often. Save, unsave, send and the scanner's shutter only buzz (callers use buzz directly).
const BUZZ: Partial<Record<Sfx, number | number[]>> = { ok: 15, wrong: [30, 40, 30], plus: [20, 60, 20], micOn: 10, micOff: 10 };
export const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not supported (iPhone Safari) */ } };

export function sfx(name: Sfx, vol = 0.35) {
  if (typeof window === "undefined" || document.hidden) return;
  if (BUZZ[name]) buzz(BUZZ[name]!);
  if (!soundOn()) return;
  const c = ac(); if (!c) return;
  let b = bufs.get(name);
  // shortcut: the first play of each sound waits for its fetch (~5 KB); preload on first tap if that lag shows
  if (!b) bufs.set(name, (b = fetch(`/sfx/${name}.m4a`).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).catch(() => null)));
  void b.then((buf) => {
    if (!buf) return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf;
    // The tones fade away on their own but begin at full volume, and that jump is the hard edge you hear — most of
    // all on the mic, which is tapped twice in a row. 40 ms of fade-in rounds the start without feeling slow.
    const t0 = c.currentTime, atk = Math.min(0.04, buf.duration / 4);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + atk);
    s.connect(g).connect(c.destination); s.start();
  });
}
