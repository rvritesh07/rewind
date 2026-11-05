"use client";
// Registers the service worker, keeps saved papers cached for offline use, and remembers the "install app" prompt.
import { useEffect } from "react";
import { readSaved } from "@/lib/savedSync";

declare global { interface Window { __rwInstall?: Event & { prompt?: () => Promise<void> } } }

export default function AppShell() {
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); window.__rwInstall = e as Window["__rwInstall"]; window.dispatchEvent(new Event("rw-installable")); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (!("serviceWorker" in navigator)) return () => window.removeEventListener("beforeinstallprompt", onPrompt);
    const cacheSaved = () => navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "cache-pages", paths: readSaved().map((id) => `/paper/${id}`) })).catch(() => {});
    navigator.serviceWorker.register("/sw.js").then(cacheSaved).catch(() => {});
    window.addEventListener("rw-saved", cacheSaved);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("rw-saved", cacheSaved); };
  }, []);
  return null;
}
