// Rewind on the Home Screen. Android's browser offers a real one-tap install, which AppShell catches and keeps in
// window.__rwInstall; an iPhone has no such box, so it is simply told where Add to Home Screen is. On an iPhone this
// also decides notifications: Safari gives a plain web page no PushManager at all, only an installed one.
const LATER = "rw-install-later";
const DAYS = 10 * 86400_000;

export const installed = () =>
  typeof window !== "undefined" &&
  (matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const isIos = () =>
  typeof navigator !== "undefined" &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/** The browser has an install box for us (Android, desktop Chrome). */
export const canInstall = () => typeof window !== "undefined" && Boolean(window.__rwInstall);

const SEEN = "rw-visits";
/** Count this visit. Someone who arrived from a search and is still on their first page is reading, not choosing an app. */
export function countVisit() {
  try { const n = Number(localStorage.getItem(SEEN) || 0) + 1; localStorage.setItem(SEEN, String(n)); return n; } catch { return 1; }
}
const visits = () => { try { return Number(localStorage.getItem(SEEN) || 0); } catch { return 0; } };

/** Offer the Home Screen: not already there, something to offer, been here before, and not put off in the last 10 days. */
export function shouldOfferInstall() {
  if (typeof window === "undefined" || installed()) return false;
  if (!canInstall() && !isIos()) return false; // another browser: no box and no steps worth showing
  if (visits() < 2) return false;              // never block a first-time reader's first page
  try { return Date.now() - Number(localStorage.getItem(LATER) || 0) > DAYS; } catch { return false; }
}
export function installLater() { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* private mode */ } }

/** The browser's own install box. True once it has been shown; the appinstalled event says whether they went through. */
export async function install() {
  const e = window.__rwInstall;
  if (!e?.prompt) return false;
  await e.prompt();
  window.__rwInstall = undefined;
  return true;
}
