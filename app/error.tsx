"use client";
// Something broke while showing a page: say so plainly and offer a way forward, instead of the framework's error screen.
import Link from "@/components/Link";
import { useEffect, useState } from "react";
import Doodle from "@/components/Doodle";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  // offline, it isn't our side: say so, and load the page again by itself once the internet is back
  const [off, setOff] = useState(false);
  useEffect(() => { setOff(!navigator.onLine); const back = () => location.reload(); addEventListener("online", back); return () => removeEventListener("online", back); }, []);
  if (off) return (
    <main className="wrap rw-state">
      <Doodle d="signal" />
      <h1>You&apos;re offline</h1>
      <p>This page needs the internet. It opens by itself when you&apos;re back online.</p>
      {location.pathname !== "/saved" && <div className="rw-state-acts"><a className="rw-btn ink" href="/saved">Open saved papers</a></div>}
    </main>);
  return (
    <main className="wrap rw-state">
      <Doodle d="pencil" />
      <h1>Something went wrong on our side</h1>
      <p>Please try again in a moment.</p>
      <div className="rw-state-acts">
        <button type="button" className="rw-btn ink" onClick={() => reset()}>Try again</button>
        <Link className="rw-btn line" href="/">Go to the home page</Link>
      </div>
    </main>);
}
