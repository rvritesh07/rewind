import Link from "@/components/Link";
import RequestPaper from "@/components/RequestPaper";
import { getLang } from "@/lib/lang";

export const metadata = { alternates: { canonical: "/request" }, title: "Request a paper", description: "Can't find a question paper? Tell us which one and we'll look for it." };

// "Request a paper" from the menu: the same request form as under every list, open, beside what happens next.
export default async function RequestPage() {
  const lang = await getLang(); const hi = lang === "hi";
  return (
    <main className="wrap rw-page">
      <nav className="rw-crumbs" aria-label="Breadcrumb"><Link href="/">{hi ? "होम" : "Home"}</Link><span className="sep" aria-hidden="true">/</span><span aria-current="page">{hi ? "पेपर का अनुरोध" : "Request a paper"}</span></nav>
      <header className="rw-ph"><div><h1>{hi ? "पेपर का अनुरोध करें" : "Request a paper"}</h1>
        <p>{hi ? "कोई पेपर नहीं मिल रहा? बताइए कौन सा, हम उसे ढूँढेंगे।" : "Can't find a paper? Tell us which one and we'll look for it."}</p></div></header>
      <div className="rw-split">
        <div className="rw-card rw-rq"><RequestPaper lang={lang} open /></div>
        <aside className="rw-aside"><div className="rw-card rw-aside-card">
          <h3>{hi ? "आगे क्या होगा" : "What happens next"}</h3>
          <ol><li>{hi ? "बताइए कौन-सा पेपर चाहिए: बोर्ड या यूनिवर्सिटी, कोर्स, विषय और साल।" : "Tell us the paper: board or university, course, subject and year."}</li>
            <li>{hi ? "हम ये पेपर ढूँढकर जल्द जोड़ेंगे।" : "We'll look for it and add it as soon as we can."}</li>
            <li>{hi ? "पेपर आपके पास है? उसे अपलोड करें, ताकि दूसरे भी पढ़ सकें।" : "Have the paper yourself? Upload it so others can read it too."}</li></ol>
          <Link className="rw-btn line" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
        </div></aside>
      </div>
    </main>
  );
}
