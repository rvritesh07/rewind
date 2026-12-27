import Link from "@/components/Link";
import Logo from "./Logo";
import { HeaderBack, SavedCount } from "./ClientBits";
import UserMenu from "./UserMenu";
import type { Category } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { loc } from "@/lib/util";
import { SITE } from "@/lib/site";
import { cookies } from "next/headers";

// who was signed in last time on this device (picture + first letter), so the menu button shows it from the first
// paint instead of the empty person icon. Only for looks; the real sign-in is still checked in the browser.
async function lastMe(): Promise<{ a?: string; i?: string } | null> {
  try { const v = (await cookies()).get("rw_me")?.value; if (!v) return null; const o = JSON.parse(decodeURIComponent(v)); return { a: typeof o.a === "string" && /^https:\/\//.test(o.a) ? o.a : undefined, i: typeof o.i === "string" ? o.i.slice(0, 1) : undefined }; } catch { return null; }
}

export default async function Header({ cats, lang }: { cats: Category[]; lang: Lang }) {
  return (
    <header className="header"><div className="wrap">
      <HeaderBack lang={lang} />
      <Link href="/" className="logo" aria-label={`${SITE.name} home`}><Logo /></Link>
      <nav className="nav" aria-label="Categories">
        {cats.map((c) => <Link key={c.id} href={`/papers?category=${c.id}`}>{loc(lang, c.name, c.name_hi)}</Link>)}
        <Link href="/blog">{lang === "hi" ? "ब्लॉग" : "Blog"}</Link>
      </nav>
      <div className="hd-right"><SavedCount lang={lang} /><UserMenu lang={lang} me={await lastMe()} cats={cats} /></div>
    </div></header>
  );
}
