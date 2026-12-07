"use client";
// Ad demo mode: shows where ads would go, and what the "watch a short ad" step feels like, before AdSense approves the
// site (Google sends nothing until then, not even test ads). Open any page with ?ads=demo to turn it on for this
// browser, ?ads=off to turn it off. Nothing is loaded from Google and nobody else sees it.
// shortcut: demo only, remove once real ad units are live
import { plusHere } from "./plusClient";
const KEY = "rw-ads-demo";

export function adDemo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(location.search).get("ads");
    if (q === "demo") localStorage.setItem(KEY, "1"); else if (q === "off") localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === "1" && !plusHere(); // Plus: no ads, even in the demo
  } catch { return false; }
}

/** Papers already "unlocked" in this demo (so a gate shows once per paper, like the real thing). */
const seen = new Set<string>();
export const demoGateOnce = (k: string) => (seen.has(k) ? false : (seen.add(k), true));

/** A pretend rewarded ad: full screen, 5 seconds, then the reward. Closing early = not rewarded, like the real one. */
export function demoRewarded(hi = false): Promise<"granted" | "closed"> {
  return new Promise((res) => {
    const el = document.createElement("div"); el.className = "ad-rw"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div class="ad-rw-top"><span class="ad-tag">Ad · demo</span><b class="ad-rw-t"></b><button type="button" class="ad-rw-x" aria-label="Close">✕</button></div>
      <div class="ad-rw-mid"><div class="ad-rw-art"><i></i><i></i><i></i></div><p>${hi ? "यहाँ विज्ञापन का वीडियो चलेगा" : "The advertiser's video plays here"}</p></div>
      <div class="ad-rw-bar"><i></i></div>`;
    document.body.appendChild(el);
    const t = el.querySelector(".ad-rw-t")!, x = el.querySelector<HTMLButtonElement>(".ad-rw-x")!;
    let left = 5, done = false;
    const tick = () => { t.textContent = left > 0 ? (hi ? `इनाम ${left} सेकंड में` : `Reward in ${left}s`) : (hi ? "इनाम मिल गया ✓" : "Reward earned ✓"); };
    tick(); const iv = setInterval(() => { left--; tick(); if (left <= 0) { clearInterval(iv); done = true; el.classList.add("done"); } }, 1000);
    x.onclick = () => { clearInterval(iv); el.remove(); res(done ? "granted" : "closed"); }; x.focus();
  });
}
