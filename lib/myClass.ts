"use client";
// The student's own class (board · class), picked once on the home page and kept on this device. Home shows its
// subjects first and the search suggestions put its matches on top. b / g: board and class ids, l: a short label.
export type MyClass = { b: string; g: string; l: string };
const KEY = "rw_class";
export function readClass(): MyClass | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v.b === "string" && typeof v.g === "string" ? v : null; } catch { return null; }
}
export function writeClass(c: MyClass | null) {
  try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  dispatchEvent(new Event("rw:class"));
}
