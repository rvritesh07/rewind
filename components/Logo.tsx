import { SITE } from "@/lib/site";
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="var(--ink)" />
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="var(--ink)" strokeWidth="2.6" />
      <path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export default function Logo({ size }: { size?: number }) {
  return <><LogoMark size={size} /><span>{SITE.name.toLowerCase()}<span className="dot">.</span></span></>;
}
