"use client";
// Something broke while showing a page: say so plainly and offer a way forward, instead of the framework's error screen.
import Link from "@/components/Link";
import { useEffect } from "react";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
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
