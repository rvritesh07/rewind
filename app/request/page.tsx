import Doodle from "@/components/Doodle";
import Hero, { Tiles } from "@/components/Hero";
import RequestPaper from "@/components/RequestPaper";
import Scene from "@/components/Scene";
import { getLang } from "@/lib/lang";

export const metadata = { alternates: { canonical: "/request" }, title: "Request a paper", description: "Can't find a question paper? Tell us which one and we'll look for it." };

// "Request a paper" from the menu: the same request form as under every list, open, beside what happens next.
export default async function RequestPage() {
  const lang = await getLang(); const hi = lang === "hi";
  return (
    <main className="wrap rw-page">
      <Hero title={hi ? "पेपर का अनुरोध करें" : "Request a paper"} art={<Scene d="chute" size={210} />}
        lead={hi ? "बताइए कौन सा चाहिए, हम उसे ढूँढेंगे।" : "Tell us which one and we'll look for it."} />
      <div className="rw-split">
        <div className="rw-card rw-rq"><RequestPaper lang={lang} open /></div>
        <aside className="rw-aside"><Tiles row label={hi ? "आगे क्या होगा" : "What happens next"} items={[
          { art: <Doodle d="seek" size={80} />, t: hi ? "हम ढूँढते हैं" : "We look for it", s: hi ? "मिलते ही जोड़ देते हैं।" : "And add it as soon as we find it." },
          { art: <Scene d="mail" size={80} later />, t: hi ? "आपको बताते हैं" : "You hear from us", s: hi ? "साइन इन करके भेजें, पेपर आते ही ख़बर मिलेगी।" : "Sign in before you send, and we'll tell you when it's here." },
          { art: <Scene d="snap" size={80} later />, t: hi ? "पेपर आपके पास है?" : "Have it yourself?", s: hi ? "अपलोड करें, ताकि दूसरे भी पढ़ें।" : "Upload it so others can read it too.", href: "/upload" },
        ]} /></aside>
      </div>
    </main>
  );
}
