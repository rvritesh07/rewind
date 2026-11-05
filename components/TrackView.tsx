"use client";
import { useEffect } from "react";
import { pushRecent } from "@/lib/recent";
export default function TrackView({ id, title, sub }: { id: string; title: string; sub: string }) {
  useEffect(() => { pushRecent({ id, title, sub }); }, [id, title, sub]);
  return null;
}
