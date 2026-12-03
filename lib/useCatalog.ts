"use client";
import { useEffect, useState } from "react";
import { unpackFacets, type PackedFacets } from "./facetPack";
import type { Facet } from "./types";

// One request per page load, shared by every finder on the page; retried once if it fails.
let pending: Promise<Facet[]> | null = null;
let ready: Facet[] | null = null; // once loaded, a finder that remounts (every pick on the papers page) starts with it at once — no placeholder flash, no page jump
const load = (): Promise<Facet[]> => {
  if (!pending) pending = fetch("/api/catalog").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((p: PackedFacets) => (ready = unpackFacets(p)))
    .catch((e) => { pending = null; throw e; });
  return pending;
};

/** The catalog: the one handed in by the server (if any), otherwise fetched after the page has shown — or, with
 *  `when` false, not until `when` turns true (search suggestions: only once something is typed; the catalog is ~180 KB). */
export function useCatalog(given?: Facet[] | PackedFacets | null, when = true): Facet[] | null {
  const [f, setF] = useState<Facet[] | null>(() => (given ? unpackFacets(given) : ready));
  useEffect(() => {
    if (f || !when) return; let live = true;
    // offline, it doesn't wait 2 s to retry: it fails at once (an empty catalog) and tries again when the phone is back online
    load().catch(() => (navigator.onLine ? new Promise<Facet[]>((res) => setTimeout(() => res(load()), 2000)) : Promise.reject())).then((x) => { if (live) setF(x); }).catch(() => { if (live) setF([]); });
    return () => { live = false; };
  }, [f, when]);
  useEffect(() => {
    if (!f || f.length) return;
    const back = () => setF(null); addEventListener("online", back); return () => removeEventListener("online", back);
  }, [f]);
  return f;
}
