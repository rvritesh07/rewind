"use client";
// Something broke while showing a page: say so plainly and offer a way forward, instead of the framework's error screen.
import Link from "@/components/Link";
import { useEffect, useState } from "react";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  // offline, it isn't our side: say so, and load the page again by itself once the internet is back
  const [off, setOff] = useState(false);
  useEffect(() => { setOff(!navigator.onLine); const back = () => location.reload(); addEventListener("online", back); return () => removeEventListener("online", back); }, []);
  if (off) return (
    <main className="wrap" style={{ paddingBlock: 60 }}>
      <div className="empty">
        <h3>You&apos;re offline</h3>
        <p>This page needs the internet. It opens by itself when you&apos;re back online.</p>
        {location.pathname !== "/saved" && <p style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <a className="btn btn-primary" href="/saved">Open saved papers</a>
        </p>}
      </div>
    </main>);
  return (
    <main className="wrap" style={{ paddingBlock: 60 }}>
      <div className="empty">
        <h3>Something went wrong on our side</h3>
        <p>This page didn&apos;t load properly. Please try again — if it keeps happening, the paper may be temporarily unavailable.</p>
        <p style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={() => reset()}>Try again</button>
          <Link className="btn" href="/">Go to the home page</Link>
        </p>
      </div>
    </main>);
}
