// Line icons for the paper-sharing badges (in place of emoji, to match the rest of the site).
const P: Record<string, string> = {
  sprout: "M12 21v-8M12 13c0-4-3-7-8-7 0 4 3 7 8 7zM12 13c0-3 2-6 7-6 0 3-2 6-7 6z",
  hands: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  cap: "M22 10 12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4",
};
export default function BadgeIcon({ k, size = 16 }: { k: string; size?: number }) {
  return <svg className="bdg-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k] || P.sprout} /></svg>;
}
