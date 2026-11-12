"use client";
import { useEffect, useState } from "react";
import { unpackFacets, type PackedFacets } from "./facetPack";
import type { Facet } from "./types";

// One request per page load, shared by every finder on the page; retried once if it fails.
let pending: Promise<Facet[]> | null = null;
const load = (): Promise<Facet[]> => {
  if (!pending) pending = fetch("/api/catalog").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((p: PackedFacets) => unpackFacets(p))
    .catch((e) => { pending = null; throw e; });
  return pending;
};

/** The catalog: the one handed in by the server (if any), otherwise fetched after the page has shown. */
export function useCatalog(given?: Facet[] | PackedFacets | null): Facet[] | null {
  const [f, setF] = useState<Facet[] | null>(() => (given ? unpackFacets(given) : null));
  useEffect(() => {
    if (f) return; let live = true;
    load().catch(() => new Promise<Facet[]>((res) => setTimeout(() => res(load()), 2000))).then((x) => { if (live) setF(x); }).catch(() => { if (live) setF([]); });
    return () => { live = false; };
  }, [f]);
  return f;
}
