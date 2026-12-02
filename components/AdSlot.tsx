"use client";
// A banner ad's place. For now it only shows in ad demo mode (lib/adDemo): a labelled box the size a real banner would
// take, so the spots can be compared on a phone before AdSense is approved. Outside demo mode it renders nothing.
import { useEffect, useState } from "react";
import { adDemo } from "@/lib/adDemo";
import "./ads.css";

export default function AdSlot({ spot, name, className = "" }: { spot: string; name: string; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(adDemo()), []);
  if (!on) return null;
  return (
    <aside className={`ad-slot ${className}`} aria-label="Advertisement (demo)">
      <span className="ad-tag">Ad · demo</span>
      <div className="ad-box"><b>{spot}</b><span>{name}</span><small>320 × 100 on phones · 728 × 90 on computers</small></div>
    </aside>);
}
