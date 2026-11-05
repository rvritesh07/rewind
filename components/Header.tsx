import Link from "next/link";
import Logo from "./Logo";
import { SavedCount } from "./ClientBits";
import UserMenu from "./UserMenu";
import type { Category } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { loc } from "@/lib/util";
import { SITE } from "@/lib/site";

export default function Header({ cats, lang }: { cats: Category[]; lang: Lang }) {
  return (
    <header className="header"><div className="wrap">
      <Link href="/" className="logo" aria-label={`${SITE.name} home`}><Logo /></Link>
      <nav className="nav" aria-label="Categories">
        {cats.map((c) => <Link key={c.id} href={`/papers?category=${c.id}`}>{loc(lang, c.name, c.name_hi)}</Link>)}
      </nav>
      <div className="hd-right"><SavedCount lang={lang} /><UserMenu lang={lang} shareUrl={`https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`} /></div>
    </div></header>
  );
}
