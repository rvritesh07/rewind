import Link from "@/components/Link";
import { SITE } from "@/lib/site";
import { DICT, type Lang } from "@/lib/i18n";

// About, Contact, Privacy, Terms, Removal requests: at the end of the menu everywhere, and in the footer on laptops and up
// (components/UserMenu), where the footer is left out.
export function siteInfo(lang: Lang | string) {
  const hi = lang === "hi";
  return [
    { href: "/about", label: hi ? "हमारे बारे में" : "About" },
    { href: "/contact", label: hi ? "संपर्क" : "Contact" },
    { href: "/privacy", label: hi ? "प्राइवेसी" : "Privacy" },
    { href: "/terms", label: hi ? "नियम" : "Terms" },
    { href: "/plus", label: "Rewind Plus" },
    { href: "/refunds", label: hi ? "रिफ़ंड" : "Refunds" },
    { href: "/shipping", label: hi ? "डिलीवरी" : "Shipping" },
    { href: "/removal", label: hi ? "पेपर हटवाएँ" : "Removal requests" },
  ];
}
export const InfoLink = ({ href, label, onClick }: { href: string; label: string; onClick?: () => void }) =>
  href.startsWith("mailto:") ? <a href={href} onClick={onClick}>{label}</a> : <Link href={href} onClick={onClick}>{label}</Link>;
export const siteNote = (lang: Lang | string) => `© ${new Date().getFullYear()} ${SITE.name} · ${DICT[lang === "hi" ? "hi" : "en"].footer}`;
