"use client";
import { useState } from "react";
import { SITE_KEY, Turnstile, sendHumanToken } from "./Turnstile";
import type { Lang } from "@/lib/i18n";
import Doodle from "./Doodle";

export default function VerifyBox({ lang, next }: { lang: Lang; next: string }) {
  const hi = lang === "hi"; const [state, setState] = useState<"wait" | "ok" | "bad">("wait"); const [k, setK] = useState(0);
  // a download leaves no page behind it: go back to its paper, which starts the download and says what's next
  const paper = next.match(/^\/api\/download\/([\w-]+)/)?.[1], to = paper ? `/paper/${paper}?gate=dl` : next;
  const done = async (t: string) => {
    if (!t) return; const ok = await sendHumanToken(t);
    // shown inside a paper's viewer box: reload the paper's page itself, so the real viewer opens instead of a page-in-a-page
    if (ok) { setState("ok"); if (window.top && window.top !== window) window.top.location.reload(); else window.location.replace(to); } else { setState("bad"); setK((x) => x + 1); }
  };
  return (
    <main className="wrap rw-state vf">
      <div className="vf-card">
        <Doodle d="robot" size={170} />
        <h1>{hi ? "एक छोटी-सी जाँच" : "One quick check"}</h1>
        <p>{hi ? "बस देख रहे हैं कि आप स्टूडेंट हैं, रोबोट नहीं।" : "Just making sure you're a student, not a robot."}</p>
        {SITE_KEY ? <Turnstile action="verify" onToken={done} resetKey={k} /> : <a className="rw-btn ink" href={to}>{hi ? "आगे बढ़ें" : "Continue"}</a>}
        {state === "ok" && <p className="vf-ok">{paper ? (hi ? "हो गया! आपके पेपर पर ले जा रहे हैं…" : "Done! Taking you back to your paper…") : hi ? "हो गया! खोल रहे हैं…" : "Done! Opening…"}</p>}
        {state === "bad" && <p className="vf-bad">{hi ? "जाँच पूरी नहीं हुई। फिर से कोशिश करें।" : "That didn't go through. Please try again."}</p>}
      </div>
    </main>
  );
}
