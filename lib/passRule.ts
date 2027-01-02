// Free papers a day, then a short ad (or Plus) for more. Shared by the server and the browser.
// On since 24 Dec 2026: NEXT_PUBLIC_REWARDS in .github/workflows/site-cf.yml, read at build time. Anything but "on" lifts the limits.
export const REWARDS = process.env.NEXT_PUBLIC_REWARDS === "on";
/** Whether an ad can actually be shown. Unset until Ad Manager approves the site: with no unit nothing loads from
 *  Google, so the gate must not offer an ad and the privacy page must not claim Google ad cookies. */
export const ADS_ON = Boolean(process.env.NEXT_PUBLIC_AD_REWARDED_UNIT);

export type PassKind = "revi" | "dl";
// Revi: 5 new papers a day · downloads: 5 a day. A paper once opened (free or by an ad) stays the student's for good.
// Revi was 2 while a short ad could buy more; with no ads until the site is approved, the limit is the only wall a
// student meets, so it is set where a first visit doesn't end at one. Downloads were 3 until 2 Jan 2027: half of all visits
// ended at the limit and 94% of students never came back.
export const FREE: Record<PassKind, number> = { revi: 5, dl: 5 };
export type Via = "free" | "ad" | "plus";
export type Pass = { ok: boolean; via?: Via; n: number; of: number };

/** Today in India (the free papers come back at midnight IST). */
export const istDay = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

/** own: how this paper was opened before (if ever) · used: free papers opened today. `take` = record a free one now. */
export function decide(own: Via | undefined, used: number, of: number): Pass & { take: boolean } {
  if (own) return { ok: true, via: own, n: used, of, take: false };
  if (used < of) return { ok: true, via: "free", n: used + 1, of, take: true };
  return { ok: false, n: used, of, take: false };
}
