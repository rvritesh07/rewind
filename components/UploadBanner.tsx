import Link from "@/components/Link";
import type { Lang } from "@/lib/i18n";

// Homepage call to share a paper.
export default function UploadBanner({ lang }: { lang: Lang; total?: number }) {
  const hi = lang === "hi";
  return (
    <section className="upb" aria-labelledby="upb-h">
      <div className="upb-copy">
        <span className="upb-kicker">{hi ? "आपके पास पुराना पेपर है?" : "Got last year's paper?"}</span>
        <h2 id="upb-h">{hi ? <>फ़ोटो खींचें और जूनियर्स के साथ शेयर करें</> : <>Photograph it and share it with your juniors</>}</h2>
        <p>{hi ? "फ़ोटो या PDF डालो, बाकी हम कर देंगे — साफ़ करके, टाइप करके, सबके लिए मुफ़्त।" : "Drop a photo or PDF. We clean it, retype it and make it free for every student after you."}</p>
        <div className="upb-row">
          <Link href="/upload" className="upb-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" /></svg>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
          <span className="upb-meta">{hi ? "फ़ोटो या PDF · 1 मिनट" : "Photo or PDF · takes a minute"}</span>
        </div>
      </div>
    </section>
  );
}
