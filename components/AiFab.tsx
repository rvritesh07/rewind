"use client";
// The AI circle on every page except paper pages (they have their own, for that paper) and admin.
import { usePathname } from "next/navigation";
import AiHelper from "./AiHelper";
import type { Lang } from "@/lib/i18n";

export default function AiFab({ lang }: { lang: Lang }) {
  const path = usePathname() || "/";
  if (path.startsWith("/paper/") || path.startsWith("/admin")) return null;
  return <AiHelper lang={lang} label={lang === "hi" ? "किसी भी पेपर की फ़ोटो या PDF" : "Photos or a PDF of any paper"} />;
}
