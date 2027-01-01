"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPage } from "@/lib/track";
/** Counts each page opened (lib/visits: totals only, nobody is followed). */
export default function Track() {
  const p = usePathname();
  useEffect(() => { const t = setTimeout(() => trackPage(p), 800); return () => clearTimeout(t); }, [p]); // a page left at once isn't a view
  return null;
}
