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
