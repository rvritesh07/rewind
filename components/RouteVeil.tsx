"use client";
// A moment of calm between screens: after signing in, the page is covered by the site's own background
// with Rewind's mark rewinding in the middle, while the next page loads behind it; it fades away as soon as that page
// is in (at least ~0.7 s so it never just flickers, at most 4 s). veil() starts it. Signing out gets it too, with a
// goodbye under the mark (bye()).
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { client } from "@/lib/authClient";
import "./veil.css";
import { adDemo } from "@/lib/adDemo";

/** to: where we're going (skipped when that's this very page: nothing would load). */
export const veil = (to?: string) => {
  if (typeof window === "undefined" || (to && new URL(to, location.href).href === location.href)) return;
  dispatchEvent(new Event("rw:veil"));
};
/** The Sign out buttons: the goodbye covers the page, and it signs out behind it. The account page goes to Home; any other stays. */
export const bye = () => { dispatchEvent(new CustomEvent("rw:veil", { detail: "bye" })); void client.auth.signOut(); };
const MIN = 700, MAX = 4000, BYE = 1800;

export default function RouteVeil() {
  const [st, setSt] = useState<"" | "in" | "out">(""); const since = useRef(0); const where = useRef(""); const [out, setOut] = useState(false); const router = useRouter();
  const path = usePathname(), q = useSearchParams()?.toString() || "", here = `${path}?${q}`;
  const leave = () => { const wait = Math.max(0, (out ? BYE : MIN) - (Date.now() - since.current)); setTimeout(() => { setSt("out"); setTimeout(() => setSt(""), 260); }, wait); };
  useEffect(() => {
    const on = (e: Event) => { const b = (e as CustomEvent).detail === "bye"; setOut(b); if (b && location.pathname === "/account") router.replace("/"); since.current = Date.now(); where.current = `${location.pathname}?${location.search.slice(1)}`; setSt("in"); };
    addEventListener("rw:veil", on); return () => removeEventListener("rw:veil", on);
  }, [router]);
  useEffect(() => { if (q.includes("ads=")) adDemo(); }, [q]); // ?ads=demo / ?ads=off on any page (lib/adDemo)
  useEffect(() => { if (st === "in" && here !== where.current) leave(); }, [here, st]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st === "in" && out && path !== "/account") leave(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st !== "in") return; const t = setTimeout(leave, MAX); return () => clearTimeout(t); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!st) return null;
  const hi = document.documentElement.lang === "hi";
  return (
    <div className={`veil ${st}${out ? " bye" : ""}`} role="status" aria-label={out ? undefined : "Loading"}>
      <svg className="veil-mark" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <rect x="4" y="4" width="56" height="56" rx="16" fill="#FFD43B" />
        <path className="vc a" d="M30 22 20 32l10 10" /><path className="vc b" d="M44 22 34 32l10 10" />
      </svg>
      {out && <p><b>{hi ? "आप साइन आउट हो गए" : "You're signed out"}</b>{hi ? "फिर मिलेंगे!" : "See you soon."}</p>}
    </div>);
}
