"use client";
// The in-page PDF viewer waits for the background human check before asking for the file.
import { useEffect, useState } from "react";
import Rewi from "./Rewi";
import { ensureHuman } from "./Turnstile";
export default function GatedFrame({ src, title }: { src: string; title: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { let live = true; ensureHuman().then(() => { if (live) setOk(true); }); return () => { live = false; }; }, []);
  return ok ? <iframe src={src} title={title} loading="lazy" /> : <div className="gf-wait" aria-busy="true"><Rewi name="loading" width={120} /></div>;
}
