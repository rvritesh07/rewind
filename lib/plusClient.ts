"use client";
// The signed-in student's Plus, kept in this browser so the badge needs no request on every page: asked again at most
// every hour (or right after a payment), so a refund shows here within the hour. Pages listen with usePlus().
import { useEffect, useState } from "react";
import { auth } from "./authClient";

export type PlusState = { until: number; plan: string | null };
const KEY = "rw_plus", FRESH = 3600_000, EV = "rw-plus";
type Saved = PlusState & { uid: string; at: number };

const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY) || "null") as Saved | null; } catch { return null; } };
export function savePlus(uid: string, s: PlusState) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, uid, at: Date.now() })); } catch { /* private mode: badge just asks again */ }
  window.dispatchEvent(new CustomEvent(EV, { detail: s }));
}
const active = (s: PlusState | null) => (s && s.until > Date.now() ? s : null);
/** Plus in this browser right now, without waiting (signing out clears it): no ads, no ad gates. */
export const plusHere = () => typeof window !== "undefined" && !!active(read());

let asking: Promise<PlusState | null> | null = null;
async function ask(): Promise<PlusState | null> {
  const s = (await auth.getSession()).data.session; if (!s) return null;
  const c = read();
  if (c && c.uid === s.user.id && Date.now() - c.at < FRESH) return active(c);
  const r = await fetch("/api/plus", { headers: { authorization: `Bearer ${s.access_token}` } }).catch(() => null);
  if (!r?.ok) return active(c && c.uid === s.user.id ? c : null);
  const j = (await r.json()) as { until: number; plan?: string | null };
  const v = { until: j.until || 0, plan: j.plan ?? null }; savePlus(s.user.id, v); return active(v);
}

/** Plus right now for whoever is signed in (null: none, or signed out; undefined: not known yet). `force` skips the
 *  hour's memory. */
export function usePlus(force = false): PlusState | null | undefined {
  const [s, set] = useState<PlusState | null | undefined>(undefined);
  useEffect(() => {
    if (force) { try { localStorage.removeItem(KEY); } catch { /* fine */ } }
    let live = true;
    void (asking ??= ask().finally(() => { asking = null; })).then((v) => { if (live) set(v); });
    const on = (e: Event) => set(active((e as CustomEvent<PlusState>).detail));
    // signing out clears it; signing in (another account, or the same one again) asks at once, so the Plus ring and
    // badge are there as soon as the account is
    const out = auth.onAuthStateChange((ev) => {
      if (ev === "SIGNED_OUT") { try { localStorage.removeItem(KEY); } catch { /* fine */ } set(null); }
      else if (ev === "SIGNED_IN") void (asking ??= ask().finally(() => { asking = null; })).then((v) => { if (live) set(v); });
    });
    window.addEventListener(EV, on);
    return () => { live = false; window.removeEventListener(EV, on); out.data.subscription.unsubscribe(); };
  }, [force]);
  return s;
}
