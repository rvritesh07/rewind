"use client";
// The general AI circle ("photos or a PDF of any paper") on Home only, where reading a paper of your own is what you
// came for (Upload is for sharing, so it has none). Paper pages have their own, for that paper. Elsewhere it sat over the right edge of list rows
// and text, so it isn't shown there.
import { usePathname } from "next/navigation";
import AiHelper from "./AiHelper";
import type { Lang } from "@/lib/i18n";

export default function AiFab({ lang }: { lang: Lang }) {
  const path = usePathname() || "/";
  if (path !== "/") return null;
  return <AiHelper lang={lang} label={lang === "hi" ? "किसी भी पेपर की फ़ोटो या PDF" : "Photos or a PDF of any paper"} />;
}
