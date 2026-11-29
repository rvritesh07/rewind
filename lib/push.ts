"use client";
// Phone notifications. A small card offers them when the app opens (and once after a first upload); Menu → Preferences
// has an on/off switch. When the phone has blocked them, the card shows how to allow them in the phone's settings —
// websites can't open those settings themselves.
const ASKED = "rw-push-asked";
const OFF = "rw-push-off";      // the student switched them off in Menu
const LATER = "rw-push-later";  // "Not now" on the card: ask again after a while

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

/** Turned on for this phone: allowed by the phone and not switched off in Menu. */
export function pushOn() { if (!pushSupported() || Notification.permission !== "granted") return false; try { return !localStorage.getItem(OFF); } catch { return true; } }
export function setOffFlag(off: boolean) { try { if (off) localStorage.setItem(OFF, "1"); else localStorage.removeItem(OFF); } catch { /* private mode */ } }
/** The app-open card: supported, not on, not switched off on purpose, and not put off in the last 10 days. */
export function shouldOffer() {
  if (!pushSupported() || pushOn()) return false;
  try { if (localStorage.getItem(OFF)) return false; const t = Number(localStorage.getItem(LATER) || 0); return Date.now() - t > 10 * 86400_000; } catch { return false; }
}
export function later() { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* private mode */ } markAsked(); }

/** Switch on: the phone's own Allow box when it hasn't decided; "blocked" when only the phone's settings can allow it.
 *  Call it straight from the tap: the Allow box is asked for before anything else is awaited, because browsers show it
 *  only while the tap is fresh (it used to wait for the sign-in first, and some phones then refused it as "blocked"). */
export async function turnOn(token?: () => Promise<string | undefined>): Promise<"on" | "blocked" | "off"> {
  if (!pushSupported()) return "off";
  const asked = Notification.permission === "default" ? Notification.requestPermission() : Promise.resolve(Notification.permission);
  markAsked(); setOffFlag(false);
  const p = await asked;
  if (p === "denied") return "blocked";
  if (p !== "granted") return "off";
  const tk = await token?.().catch(() => undefined);
  if (tk) await subscribe(tk).catch(() => false);
  return "on";
}
/** Switch off for this phone: stop the subscription here and on the server. */
export async function turnOff() {
  setOffFlag(true);
  try {
    const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe().catch(() => {}); await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: ep }) }).catch(() => {}); }
  } catch { /* nothing to stop */ }
}
/** Where to allow notifications on this device, in steps. */
export function howToAllow(hi: boolean): string[] {
  const ua = navigator.userAgent; const app = matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
  if (ios) return hi ? ["iPhone की Settings खोलें", "Notifications → Rewind", "Allow Notifications चालू करें"] : ["Open your iPhone's Settings", "Notifications → Rewind", "Turn on Allow Notifications"];
  if (android && app) return hi ? ["फ़ोन की Settings खोलें", "Apps → Rewind → Notifications", "Notifications चालू करें"] : ["Open your phone's Settings", "Apps → Rewind → Notifications", "Turn notifications on"];
  if (android) return hi ? ["एड्रेस बार में साइट के बाईं ओर वाले आइकन पर टैप करें", "Permissions → Notifications", "Allow चुनें"] : ["Tap the icon left of the address bar", "Permissions → Notifications", "Choose Allow"];
  return hi ? ["एड्रेस बार में बाईं ओर वाले आइकन पर क्लिक करें", "Notifications → Allow", "पेज फिर से खोलें"] : ["Click the icon left of the address bar", "Notifications → Allow", "Reload the page"];
}
/** Ask the app-wide card (components/PushPrompt) to run the switch-on flow, e.g. from Menu. */
export const openNotify = () => window.dispatchEvent(new Event("rw-notify"));
