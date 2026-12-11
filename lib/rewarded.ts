// A rewarded ad (Google Ad Manager, web): shown only when the student taps "Watch a short ad". Google's script loads on
// that tap, never with the page. "none" = no ad could be shown (no ad unit set, ad blocker, slow network, nothing to
// show): the paper is unlocked anyway, so a student is never stuck behind a button that does nothing.
type Out = "granted" | "closed" | "none";
import { adDemo, demoRewarded } from "./adDemo";
const UNIT = process.env.NEXT_PUBLIC_AD_REWARDED_UNIT || "";
/** Whether there is an ad to show at all. Unset until Ad Manager approves the site, and the gate must not offer
 *  "watch a short ad" when nothing can play. */
export const AD_UNIT_ON = Boolean(UNIT);

/* eslint-disable @typescript-eslint/no-explicit-any */
let gpt: Promise<boolean> | null = null;
function loadGpt(): Promise<boolean> {
  return (gpt ??= new Promise<boolean>((res) => {
    const w = window as any; w.googletag = w.googletag || { cmd: [] };
    const s = document.createElement("script"); s.async = true; s.src = "https://securepagead2.googlesyndication.com/tag/js/gpt.js";
    s.onload = () => res(true); s.onerror = () => { gpt = null; res(false); };
    document.head.appendChild(s); setTimeout(() => res(false), 8000);
  }));
}

export async function watchAd(): Promise<Out> {
  if (adDemo()) return demoRewarded(document.documentElement.lang === "hi"); // ad demo mode: a pretend ad, nothing from Google
  if (!UNIT || !(await loadGpt())) return "none";
  const g = (window as any).googletag;
  return new Promise<Out>((res) => {
    let slot: any = null, granted = false, over = false;
    const end = (o: Out) => { if (over) return; over = true; clearTimeout(wait); try { if (slot) g.destroySlots([slot]); } catch { /* gone */ } res(o); };
    const wait = setTimeout(() => end("none"), 10_000); // nothing ready in 10 s
    g.cmd.push(() => {
      slot = g.defineOutOfPageSlot(UNIT, g.enums.OutOfPageFormat.REWARDED);
      if (!slot) { end("none"); return; } // this browser can't show one
      slot.addService(g.pubads());
      const pa = g.pubads();
      pa.addEventListener("rewardedSlotReady", (e: any) => { if (e.slot !== slot) return; clearTimeout(wait); e.makeRewardedVisible(); });
      pa.addEventListener("rewardedSlotGranted", (e: any) => { if (e.slot === slot) granted = true; });
      pa.addEventListener("rewardedSlotClosed", (e: any) => { if (e.slot === slot) end(granted ? "granted" : "closed"); });
      pa.addEventListener("slotRenderEnded", (e: any) => { if (e.slot === slot && e.isEmpty) end("none"); });
      g.enableServices(); g.display(slot);
    });
  });
}
