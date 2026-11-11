"use client";
import { useState } from "react";
import Rewi from "./Rewi";
import { SITE_KEY, Turnstile, sendHumanToken } from "./Turnstile";
import type { Lang } from "@/lib/i18n";

export default function VerifyBox({ lang, next }: { lang: Lang; next: string }) {
  const hi = lang === "hi"; const [state, setState] = useState<"wait" | "ok" | "bad">("wait"); const [k, setK] = useState(0);
  const done = async (t: string) => {
    if (!t) return; const ok = await sendHumanToken(t);
    if (ok) { setState("ok"); window.location.replace(next); } else { setState("bad"); setK((x) => x + 1); }
  };
  return (
    <main className="wrap vf">
      <div className="vf-card">
        <Rewi name="loading" className="rewi-empty" />
        <h1>{hi ? "एक छोटी-सी जाँच" : "One quick check"}</h1>
        <p>{hi ? "पेपर बॉट्स से बचाने के लिए हम देखते हैं कि आप असली स्टूडेंट हैं। आमतौर पर यह अपने-आप हो जाता है।" : "To keep papers safe from bots and bulk downloaders, we check you're a real student. It usually happens on its own."}</p>
        {SITE_KEY ? <Turnstile action="verify" onToken={done} resetKey={k} /> : <a className="btn" href={next}>{hi ? "आगे बढ़ें" : "Continue"}</a>}
        {state === "ok" && <p className="vf-ok">{hi ? "हो गया! खोल रहे हैं…" : "Done! Opening…"}</p>}
        {state === "bad" && <p className="vf-bad">{hi ? "जाँच पूरी नहीं हुई। फिर से कोशिश करें।" : "That didn't go through. Please try again."}</p>}
      </div>
    </main>
  );
}
