"use client";
// Recently viewed papers, kept on this device only.
// b / g / l: the paper's board, class and a short name for that class (the home page's quick links use them)
export type Recent = { id: string; title: string; sub: string; at: number; b?: string; g?: string; l?: string };
const KEY = "rw.recent";
export function readRecent(): Recent[] { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
export function pushRecent(r: Omit<Recent, "at">) {
  try { const list = [{ ...r, at: Date.now() }, ...readRecent().filter((x) => x.id !== r.id)].slice(0, 12); localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
}
export function writeRecent(list: Recent[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 12))); } catch {} }
export function clearRecent() { try { localStorage.removeItem(KEY); } catch {} }

// Recent searches (what was typed in the search box), newest first, kept on this device only
const QKEY = "rw.searches";
export function readSearches(): string[] { try { const v = JSON.parse(localStorage.getItem(QKEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } }
export function pushSearch(q: string) {
  const t = q.trim().replace(/\s+/g, " ").slice(0, 80); if (t.length < 2) return;
  try { localStorage.setItem(QKEY, JSON.stringify([t, ...readSearches().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6))); } catch {}
}
export function clearSearches() { try { localStorage.removeItem(QKEY); } catch {} }
