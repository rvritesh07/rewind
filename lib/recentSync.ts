"use client";
// Keeps "Recently viewed" the same on every device of a signed-in student: the device's lists (lib/recent.ts) are sent
// to the account (app/api/recent) when the student signs in, opens the site, views a paper or searches, and the merged
// list the account sends back replaces the device's. Signed out, the lists stay on the device only.
import { client } from "@/lib/authClient";
import { readGone, readRecent, readSearches, readSearchTimes, writeRecent, writeSearches } from "@/lib/recent";
import type { RStore } from "@/lib/recentMerge";

let started = false, timer: ReturnType<typeof setTimeout> | undefined, last = 0;
async function send(extra: { clear?: boolean } = {}): Promise<boolean> {
  const mine = ++last;
  try {
    const tok = (await client.auth.getSession())?.data.session?.access_token; if (!tok) return false;
    const at = readSearchTimes();
    const body = { papers: readRecent(), searches: readSearches().map((q) => ({ q, at: at[q] || 1 })), drop: readGone(), ...extra };
    const r = await fetch("/api/recent", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body) });
    if (!r.ok) return false;
    const d = (await r.json()) as RStore;
    if (mine !== last) return true; // a newer sync (say, one sent after a paper was removed) is on its way: its answer counts, not this older one
    writeRecent(d.p); writeSearches(d.s);
    window.dispatchEvent(new Event("rw-recent")); // the home page's strip redraws
    return true;
  } catch { return false; }
}
/** Sends soon (a paper view and a search often come together, so they go as one call). */
export function syncRecent(wait = 800) { clearTimeout(timer); timer = setTimeout(() => { send().catch(() => {}); }, wait); }
/** "Clear history": on the account too, so the other devices drop it on their next visit. */
export function clearRecentEverywhere() { clearTimeout(timer); send({ clear: true }).catch(() => {}); }
/** One paper removed (lib/recent.ts keeps it in readGone): off the account too, or the merge would hand it straight back. */
export function dropRecentEverywhere() { clearTimeout(timer); send().catch(() => {}); }

export function startRecentSync() {
  if (started || typeof window === "undefined") return; started = true;
  window.addEventListener("rw-recent-changed", () => syncRecent());
  window.addEventListener("rw-auth", () => syncRecent(0)); // signed in (or the session woke up): pull the account's list
}
