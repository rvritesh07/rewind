"use client";
// Recently viewed papers, kept on this device; for a signed-in student also on the account (lib/recentSync.ts).
// b / g / l: the paper's board, class and a short name for that class (the home page's quick links use them)
export type Recent = { id: string; title: string; sub: string; at: number; b?: string; g?: string; l?: string };
const KEY = "rw.recent";
export function readRecent(): Recent[] { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
// tells lib/recentSync.ts there is something new to send (nothing listens in tests)
const changed = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event("rw-recent-changed")); };
export function pushRecent(r: Omit<Recent, "at">) {
  try { const list = [{ ...r, at: Date.now() }, ...readRecent().filter((x) => x.id !== r.id)].slice(0, 12); localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
  writeGone(readGone().filter((x) => x.id !== r.id)); // opened again: it belongs on the list
  changed();
}
export function writeRecent(list: Recent[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 12))); } catch {} }
// Papers taken off the list here, with the time of the view that was removed. lib/recentSync.ts sends them with every
// sync, so the account forgets them even if a sync crossed paths with the removal or another device still has them.
const GKEY = "rw.recent.gone";
export type Gone = { id: string; at: number };
export function readGone(): Gone[] { try { const v = JSON.parse(localStorage.getItem(GKEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
function writeGone(xs: Gone[]) { try { if (xs.length) localStorage.setItem(GKEY, JSON.stringify(xs.slice(0, 30))); else localStorage.removeItem(GKEY); } catch {} }
/** One paper off the list. The account keeps its own copy, so lib/recentSync.ts has to drop it there too. */
export function removeRecent(id: string) {
  const all = readRecent(), at = all.find((r) => r.id === id)?.at || 0;
  writeRecent(all.filter((r) => r.id !== id));
  writeGone([{ id, at }, ...readGone().filter((x) => x.id !== id)]);
}
export function clearRecent() { try { localStorage.removeItem(KEY); localStorage.removeItem(GKEY); } catch {} }

// Recent searches (what was typed in the search box), newest first. When each was made is kept beside them (ATKEY),
// so the account can order searches from different devices
const QKEY = "rw.searches", ATKEY = "rw.searches.at";
export function readSearchTimes(): Record<string, number> { try { return JSON.parse(localStorage.getItem(ATKEY) || "{}") || {}; } catch { return {}; } }
export function writeSearches(xs: { q: string; at: number }[]) {
  try { localStorage.setItem(QKEY, JSON.stringify(xs.map((x) => x.q))); localStorage.setItem(ATKEY, JSON.stringify(Object.fromEntries(xs.map((x) => [x.q, x.at])))); } catch {}
}
export function readSearches(): string[] { try { const v = JSON.parse(localStorage.getItem(QKEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function pushSearch(q: string) {
  const t = q.trim().replace(/\s+/g, " ").slice(0, 80); if (t.length < 2) return;
  const at = readSearchTimes();
  writeSearches([{ q: t, at: Date.now() }, ...readSearches().filter((x) => x.toLowerCase() !== t.toLowerCase()).map((q) => ({ q, at: at[q] || 1 }))].slice(0, 6));
  changed();
}
export function clearSearches() { try { localStorage.removeItem(QKEY); localStorage.removeItem(ATKEY); } catch {} }
