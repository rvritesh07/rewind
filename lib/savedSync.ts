"use client";
// Saved papers live on the device (localStorage) for everyone. When a student signs in, the account becomes the
// source of truth: device saves are merged in ONCE, at the moment of signing in on that device. After that the
// device only mirrors the account, so a paper removed on the phone stays removed on the laptop too (before, every
// page load re-uploaded the device list and brought removed papers back).
import { client } from "@/lib/authClient";
import { startRecentSync } from "@/lib/recentSync";

const KEY = "rw.saved";
const OWNER = "rw.saved.owner"; // which account this device's list already mirrors
export function readSaved(): string[] { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function writeSaved(ids: string[]) { try { localStorage.setItem(KEY, JSON.stringify(Array.from(new Set(ids)))); window.dispatchEvent(new Event("rw-saved")); } catch {} }
const PEND = "rw.saved.pending"; // saves / removals made while the account couldn't be reached: sent on the next pull
const readPend = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(PEND) || "{}"); } catch { return {}; } };
const writePend = (p: Record<string, boolean>) => { try { Object.keys(p).length ? localStorage.setItem(PEND, JSON.stringify(p)) : localStorage.removeItem(PEND); } catch {} };
const getOwner = () => { try { return localStorage.getItem(OWNER); } catch { return null; } };
const setOwner = (v: string | null) => { try { v ? localStorage.setItem(OWNER, v) : localStorage.removeItem(OWNER); } catch {} };

let userId: string | null = null;
// the account's list lives on our server (Cloudflare D1): app/api/saved
async function api(body: object): Promise<{ ids?: string[]; error?: string } | null> {
  try {
    const tok = (await client.auth.getSession())?.data.session?.access_token; if (!tok) return null;
    const r = await fetch("/api/saved", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body) });
    return await r.json();
  } catch { return null; }
}
let started = false;
let edits = 0; // bumps on every save/remove so a slower server read never overwrites a newer tap
let lastPull = 0;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function pull(merge: boolean) {
  const sb = client; if (!userId) return;
  const uid = userId; const at = edits; lastPull = Date.now();
  const pend = readPend();
  for (const [id, on] of Object.entries(pend)) if (!on) { const x = await api({ id, on: false }); if (!x || x.error) return; } // still unreachable: the phone's list stays as it is
  const adds = Object.entries(pend).filter(([, on]) => on).map(([id]) => id);
  const r = await api({ merge: [...(merge ? readSaved() : []), ...adds].filter((x) => UUID.test(x)) });
  if (!r || !Array.isArray(r.ids) || uid !== userId || at !== edits) return;
  writePend({});
  setOwner(uid);
  writeSaved(r.ids as string[]);
}

export function startSync() {
  if (started || typeof window === "undefined") return; started = true;
  startRecentSync(); // before the first auth event, which pulls the account's Recently viewed
  const sb = client;
  sb.auth.onAuthStateChange((event, session) => {
    const uid = session?.user?.id || null;
    if (uid && uid !== userId) {
      userId = uid;
      // merge the device list only the first time this account is used on this device; otherwise just mirror it
      const merge = getOwner() !== uid;
      setTimeout(() => { pull(merge).catch(() => {}); }, 0);
    }
    if (!uid && userId) { userId = null; if (event === "SIGNED_OUT") { setOwner(null); writePend({}); writeSaved([]); } }
    if (!uid) userId = null;
    window.dispatchEvent(new Event("rw-auth"));
  });
  // coming back to the tab: pick up changes made on another device
  const refresh = () => { if (userId && document.visibilityState === "visible" && Date.now() - lastPull > 20000) pull(false).catch(() => {}); };
  document.addEventListener("visibilitychange", refresh); window.addEventListener("focus", refresh);
}

export function currentUser() { return userId; }

export async function toggleSaved(id: string) {
  const cur = readSaved(); const on = cur.includes(id); edits++;
  writeSaved(on ? cur.filter((x) => x !== id) : [id, ...cur]);
  // just kept a paper: a moment they want to hear about this subject again (PushPrompt decides whether to ask)
  if (!on) import("./push").then((m) => m.offerNotify("saved")).catch(() => {});
  const sb = client; if (!userId) return;
  const res = await api({ id, on: !on });
  if (!res || res.error) { const p = readPend(); p[id] = !on; writePend(p); } // kept on the phone; sent to the account on the next pull
}
