"use client";
// Phone notifications: asked for once, after a student's first upload. After that the phone's own
// notification settings decide — we never ask again.
const ASKED = "rw-push-asked";

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
/** Show our "Turn on notifications?" card: supported, not decided in the phone yet, and never asked before. */
export function shouldAsk() {
  if (!pushSupported() || Notification.permission !== "default") return false;
  try { return !localStorage.getItem(ASKED); } catch { return false; }
}
export function markAsked() { try { localStorage.setItem(ASKED, String(Date.now())); } catch { /* private mode */ } }

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

/** Subscribe this phone / browser and tell the server (safe to call again: it just refreshes). */
export async function subscribe(token: string) {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { key } = await fetch("/api/push/key").then((r) => r.json());
    if (!key) return false;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  }
  const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(sub.toJSON()) });
  return r.ok;
}

/** The one-time ask: the phone shows its own Allow / Block box. */
export async function askAndSubscribe(token: string) {
  markAsked();
  if (!pushSupported()) return false;
  const p = await Notification.requestPermission();
  return p === "granted" ? subscribe(token) : false;
}
