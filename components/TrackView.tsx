"use client";
import { useEffect } from "react";
import { pushRecent } from "@/lib/recent";
export default function TrackView({ id, title, sub, b, g, l }: { id: string; title: string; sub: string; b?: string; g?: string; l?: string }) {
  useEffect(() => { pushRecent({ id, title, sub, b, g, l }); }, [id, title, sub, b, g, l]);
  return null;
}
