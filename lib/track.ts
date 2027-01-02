import type { Ev } from "./visits";
// Tells Rewind a page was opened, or that a step happened (at most once a visit, so the numbers read as people).
// The team's own browsers aren't counted (components/AdminApp marks them).
// by name: where a browser blocks storage, even naming it (window.localStorage) throws
const get = (s: "localStorage" | "sessionStorage", k: string) => { try { return window[s].getItem(k); } catch { return null; } };
const put = (s: "localStorage" | "sessionStorage", k: string, v: string) => { try { window[s].setItem(k, v); } catch { /* private mode */ } };
const send = (b: object) => { const t = JSON.stringify(b); if (!navigator.sendBeacon?.("/api/v", t)) void fetch("/api/v", { method: "POST", body: t, keepalive: true }).catch(() => {}); };
export function track(e: Ev) {
  if (get("localStorage", "rw_team") || get("sessionStorage", `rw_e:${e}`)) return;
  put("sessionStorage", `rw_e:${e}`, "1"); send({ e });
}
export function trackPage(p: string) {
  if (get("localStorage", "rw_team")) return;
  const day = new Date(Date.now() + 198e5).toISOString().slice(0, 10), was = get("localStorage", "rw_day"), visit = !get("sessionStorage", "rw_visit");
  put("localStorage", "rw_day", day); put("sessionStorage", "rw_visit", "1");
  const q = new URLSearchParams(location.search);
  send({ p, ...(was !== day ? { first: true, fresh: !was } : {}), ...(visit ? { visit: true, ref: document.referrer, tag: q.get("s"), utm: q.get("utm_source") } : {}) });
}
