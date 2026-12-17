"use client";
// Rewind's own crash reports: an error in a student's browser (a script that throws, a promise nobody caught) is sent,
// once per kind per page, to /api/errors. No third party, no personal data: the message, where in the code, the page
// path and the browser. lib/clientErrors decides what counts: noise that isn't ours (extensions, the bridges that
// in-app browsers inject) is dropped, and a page left open across a deploy reloads itself instead of filing a bug.
import { useEffect } from "react";
import { judge, shouldReload } from "@/lib/clientErrors";

export default function ErrorReport() {
  useEffect(() => {
    const seen = new Set<string>(); let sent = 0;
    const send = (message: string, stack = "") => {
      const key = message.slice(0, 120);
      if (seen.has(key) || sent >= 5) return;
      const v = judge(message, stack);
      if (v === "drop") return;
      if (v === "reload") { // its scripts were replaced by a deploy: get the new ones, at most once in ten minutes
        try { const k = "rw_stale"; if (!shouldReload(Date.now(), sessionStorage.getItem(k))) return; sessionStorage.setItem(k, String(Date.now())); location.reload(); } catch { /* private mode: leave the page alone */ }
        return;
      }
      seen.add(key); sent++;
      const body = JSON.stringify({ m: message.slice(0, 300), s: stack.slice(0, 1500), p: location.pathname.slice(0, 200) });
      try { if (!navigator.sendBeacon?.("/api/errors", new Blob([body], { type: "application/json" }))) void fetch("/api/errors", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }); } catch { /* never let reporting break the page */ }
    };
    const onErr = (e: ErrorEvent) => send(e.message || String(e.error), e.error?.stack || `${e.filename}:${e.lineno}:${e.colno}`);
    const onRej = (e: PromiseRejectionEvent) => { const r = e.reason as Error | string | undefined; send(typeof r === "string" ? r : r?.message || "Unhandled rejection", typeof r === "object" ? r?.stack : ""); };
    addEventListener("error", onErr); addEventListener("unhandledrejection", onRej);
    return () => { removeEventListener("error", onErr); removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}
