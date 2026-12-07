"use client";
// On the "page not found" at /admin: a team member already signed in on the site is let in (app/api/admin/pass sets
// the cookie, then the page loads again). Anyone else sees nothing happen. At most once in 30 seconds, so it can never loop.
import { useEffect } from "react";

export default function TeamKnock() {
  useEffect(() => {
    if (!location.pathname.startsWith("/admin") || Date.now() - Number(sessionStorage.getItem("rw-knock") || 0) < 30_000) return;
    void (async () => {
      const { client } = await import("@/lib/authClient");
      const tok = (await client.auth.getSession())?.data.session?.access_token; if (!tok) return;
      const r = await fetch("/api/admin/pass", { method: "POST", headers: { authorization: `Bearer ${tok}` } });
      if (r.status === 204) { sessionStorage.setItem("rw-knock", String(Date.now())); location.reload(); }
    })().catch(() => {});
  }, []);
  return null;
}
