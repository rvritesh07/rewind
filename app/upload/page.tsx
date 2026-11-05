import SmartUpload from "@/components/SmartUpload";
import { UploadHero } from "@/components/UploadBanner";
import { getLang } from "@/lib/lang";
import Mascot from "@/components/Mascot";
export const metadata = { title: "Upload a question paper", description: "Share a previous year question paper. We retype it and file it under the right board, class, subject and year." };
export default function UploadPage() {
  const lang = getLang();
  return (
    <main className="wrap up-page">
      <UploadHero lang={lang} />
      <div className="up6-grid"><div className="up-box"><SmartUpload /></div>
        <aside className="up6-help"><Mascot /><h3>{lang === "hi" ? "धुंधला भी चलेगा" : "Blurry is fine"}</h3><p>{lang === "hi" ? "स्कैन या फ़ोटो वाले पेपर साफ़ करके दोबारा टाइप किए जाते हैं, ताकि हर फ़ोन पर पढ़ सकें।" : "Scanned or photographed papers are cleaned and retyped so they read well on any phone."}</p></aside></div>
    </main>
  );
}
