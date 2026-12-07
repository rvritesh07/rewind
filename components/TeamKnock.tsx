"use client";
// On the "page not found" at /admin: a team member already signed in on the site is let in (app/api/admin/pass sets
// the cookie, then the page loads again). Anyone else sees nothing happen. Once per tab, so it can never loop.
import { useEffect } from "react";

export default function TeamKnock() {
  useEffect(() => {
    if (!location.pathname.startsWith("/admin") || sessionStorage.getItem("rw-knock")) return;
    void (async () => {
      const { client } = await import("@/lib/authClient");
      const tok = (await client.auth.getSession())?.data.session?.access_token; if (!tok) return;
      const r = await fetch("/api/admin/pass", { method: "POST", headers: { authorization: `Bearer ${tok}` } });
      if (r.status === 204) { sessionStorage.setItem("rw-knock", "1"); location.reload(); }
    })().catch(() => {});
  }, []);
  return null;
}
