import Link from "@/components/Link";

// each language in its own script, the way a student who reads it looks for it
const OWN: Record<string, string> = { Hindi: "हिन्दी", Bengali: "বাংলা", Assamese: "অসমীয়া", Gujarati: "ગુજરાતી", Kannada: "ಕನ್ನಡ", Malayalam: "മലയാളം", Marathi: "मराठी", Odia: "ଓଡ଼ିଆ", Punjabi: "ਪੰਜਾਬੀ", Tamil: "தமிழ்", Telugu: "తెలుగు", Urdu: "اردو", Sanskrit: "संस्कृत" };

/** The same paper in its other languages, one tap away. The one being read comes first, so it is always in view.
 *  "replace": Back still goes to the list, not through every language tried. */
export default function LangSwitch({ langs, id, hi }: { langs?: { id: string; language: string }[]; id: string; hi: boolean }) {
  if (!langs || langs.length < 2) return null;
  return (
    <nav className="rw-chips rw-langs" aria-label={hi ? "पेपर की भाषा" : "Paper language"}>
      {[...langs].sort((a, b) => Number(b.id === id) - Number(a.id === id)).map((l) => (
        <Link key={l.id} className="rw-chip" href={`/paper/${l.id}`} replace scroll={false} aria-current={l.id === id ? "page" : undefined} aria-label={l.language}>
          {l.language.split(" + ").map((x) => OWN[x] || x).join(" + ")}</Link>))}
    </nav>
  );
}
