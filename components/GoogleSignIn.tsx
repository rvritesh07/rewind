"use client";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

// "Continue with Google" through Rewind itself: Google's own button (Google Identity Services) hands us a signed
// Google ID token in a popup, and we turn it into a Rewind session. Google's screen says "continue to Rewind" —
// no supabase.co address anywhere. Until NEXT_PUBLIC_GOOGLE_CLIENT_ID is set, the old redirect button is used.
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

type Gsi = { accounts: { id: {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
} } };
declare global { interface Window { google?: Gsi } }

let loading: Promise<void> | null = null;
const loadGsi = () => (loading ??= new Promise<void>((ok, bad) => {
  if (window.google?.accounts?.id) return ok();
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => ok(); s.onerror = () => { loading = null; bad(new Error("Google sign-in didn't load")); };
  document.head.appendChild(s);
}));

const sha256hex = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");

export default function GoogleSignIn({ sb, lang, onError, onStart, fallback }: { sb: SupabaseClient; lang: string; onError: (m: string) => void; onStart?: () => void; fallback: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let live = true;
    (async () => {
      try {
        await loadGsi(); if (!live || !box.current || !window.google) return;
        // a fresh one-time value ties Google's answer to this page, so a token can't be replayed elsewhere
        const raw = crypto.randomUUID() + crypto.randomUUID();
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID, nonce: await sha256hex(raw), ux_mode: "popup", use_fedcm_for_button: true, itp_support: true,
          callback: async (r: { credential?: string }) => {
            if (!r.credential) return onError("Google sign-in was cancelled.");
            onStart?.();
            const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: r.credential, nonce: raw });
            if (error) onError(error.message);
          },
        });
        const w = Math.min(400, Math.max(220, box.current.parentElement?.clientWidth || 320));
        window.google.accounts.id.renderButton(box.current, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", logo_alignment: "center", width: w, locale: lang === "hi" ? "hi" : "en" });
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; };
  }, [sb, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!GOOGLE_CLIENT_ID || failed) return <>{fallback}</>;
  return <div className="ac-gsi" ref={box} />;
}
