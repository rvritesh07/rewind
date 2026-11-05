import SmartUpload from "@/components/SmartUpload";
import { UploadHero } from "@/components/UploadBanner";
import { getLang } from "@/lib/lang";
export const metadata = { title: "Upload a question paper", description: "Share a previous year question paper. We retype it and file it under the right board, class, subject and year." };
export default function UploadPage() {
  const lang = getLang();
  return (
    <main className="wrap up-page">
      <UploadHero lang={lang} />
      <div className="up-box"><SmartUpload /></div>
    </main>
  );
}
