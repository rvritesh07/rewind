"use client";
// Registers the service worker, keeps saved papers cached for offline use, remembers the "install app" prompt, and
// shows the suspended-account screen when there is one (components/Suspended.tsx).
import { useEffect } from "react";
import { readSaved, writeSaved } from "@/lib/savedSync";
import { loadPdfReader } from "@/lib/pdfReader";
import Suspended from "./Suspended";

declare global { interface Window { __rwInstall?: Event & { prompt?: () => Promise<void> } } }

// Arriving from the old address (public/moved.html): take in the saved papers, language and look it carried, once.
function takeMoved() {
  const u = new URL(location.href); const saved = u.searchParams.get("rw_saved"), lang = u.searchParams.get("rw_lang"), look = u.searchParams.get("rw_look");
  if (!saved && !lang && !look) return;
  ["rw_saved", "rw_lang", "rw_look"].forEach((k) => u.searchParams.delete(k)); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  const ids = (saved || "").split(".").filter((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x));
  if (ids.length) writeSaved([...readSaved(), ...ids]);
  let reload = false;
  const set = (k: string, v: string | null, ok: RegExp) => { if (v && ok.test(v) && !document.cookie.includes(`${k}=${v}`)) { document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax`; reload = true; } };
  set("lang", lang, /^(hi|en)$/); set("look", look, /^(day|sunset|night)$/);
  if (reload) location.reload(); // the page was built in the default language and look
}

export default function AppShell() {
  useEffect(() => { takeMoved(); }, []);
  // every text box grows as you type: the stylesheet does it (field-sizing), and this where the browser can't yet
  useEffect(() => {
    if (CSS.supports("field-sizing", "content")) return;
    const grow = (e: Event) => { const t = e.target; if (t instanceof HTMLTextAreaElement) { t.style.height = "auto"; t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; } };
    addEventListener("input", grow); return () => removeEventListener("input", grow);
  }, []);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); window.__rwInstall = e as Window["__rwInstall"]; window.dispatchEvent(new Event("rw-installable")); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (!("serviceWorker" in navigator)) return () => window.removeEventListener("beforeinstallprompt", onPrompt);
    // once the page has settled: every built file this visit loaded, so the worker keeps them for offline
    const keep = () => navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "keep-assets", list: performance.getEntriesByType("resource").map((x) => new URL(x.name).pathname).filter((p) => p.startsWith("/_next/static/")) })).catch(() => {});
    setTimeout(keep, 8000);
    const cacheSaved = () => navigator.serviceWorker.ready.then((r) => {
      const saved = readSaved(); r.active?.postMessage({ type: "cache-pages", paths: saved.map((id) => `/paper/${id}`) });
      if (saved.length) setTimeout(() => { loadPdfReader().catch(() => {}); }, 3000); // the PDF reader, so saved papers open offline
    }).catch(() => {});
    // updateViaCache "none": a new worker is looked for on every visit, never from the browser's cache
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((r) => { r.update().catch(() => {}); return cacheSaved(); }).catch(() => {});
    window.addEventListener("rw-saved", cacheSaved);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("rw-saved", cacheSaved); };
  }, []);
  return <Suspended />; // a suspended account sees only this screen
}
