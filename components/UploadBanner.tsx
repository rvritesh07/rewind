import Link from "next/link";
import type { Lang } from "@/lib/i18n";

// The phone-scans-a-sheet loop, shared by the homepage banner and the upload page header.
function Art() {
  return (
    <div className="upb-art" aria-hidden="true">
      <div className="upb-shelf"><i /><i /><i /><span className="upb-count">+1</span></div>
      <div className="upb-sheet"><b /><i /><i /><i /><i /><i /></div>
      <div className="upb-phone"><span className="upb-scan" /><span className="upb-cnr" /></div>
      <span className="upb-spark s1" /><span className="upb-spark s2" /><span className="upb-spark s3" />
    </div>
  );
}

// Homepage call to share a paper.
export default function UploadBanner({ lang }: { lang: Lang; total?: number }) {
  const hi = lang === "hi";
  return (
    <section className="upb" aria-labelledby="upb-h">
      <div className="upb-copy">
        <span className="upb-kicker">{hi ? "आपके पास पुराना पेपर है?" : "Got last year's paper?"}</span>
        <h2 id="upb-h">{hi ? <>फ़ोटो खींचो। <em>जूनियर्स</em> की मदद करो।</> : <>Snap it. Help your <em>juniors</em> pass.</>}</h2>
        <p>{hi ? "फ़ोटो या PDF डालो, बाकी हम कर देंगे — साफ़ करके, टाइप करके, सबके लिए मुफ़्त।" : "Drop a photo or PDF. We clean it, retype it and make it free for every student after you."}</p>
        <div className="upb-row">
          <Link href="/upload" className="upb-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" /></svg>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
          <span className="upb-meta">{hi ? "फ़ोटो या PDF · 1 मिनट" : "Photo or PDF · takes a minute"}</span>
        </div>
      </div>
      <Art />
    </section>
  );
}

// Upload page header: same look as the homepage banner, with the three steps instead of a button.
export function UploadHero({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const steps = hi
    ? [["फ़ोटो या PDF डालें", "साफ़ फ़ोटो, हर पेज की एक"], ["हम टाइप करके फ़ाइल करते हैं", "यूनिवर्सिटी, कोर्स, सेमेस्टर, साल"], ["सबके लिए मुफ़्त", "आपके जूनियर्स ढूँढ लेंगे"]]
    : [["Drop a photo or PDF", "One clear photo per page"], ["We retype and file it", "University, course, semester, year"], ["Free for everyone", "Your juniors will find it"]];
  return (
    <section className="upb upb-page" aria-labelledby="upb-h">
      <div className="upb-copy">
        <span className="upb-kicker">{hi ? "पेपर शेयर करें" : "Share a paper"}</span>
        <h1 id="upb-h">{hi ? <>आपका पुराना पेपर, किसी का <em>पास</em> होना।</> : <>Your old paper could be someone's <em>pass</em>.</>}</h1>
        <ol className="upb-steps">{steps.map(([a, b], i) => <li key={i}><span>{i + 1}</span><div><b>{a}</b><small>{b}</small></div></li>)}</ol>
      </div>
      <Art />
    </section>
  );
}
