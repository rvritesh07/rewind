import type { Metadata, Viewport } from "next";
import AiFab from "@/components/AiFab";
import UploadNotices from "@/components/UploadNotices";
import PushPrompt from "@/components/PushPrompt";
import "./globals.css";
import "./sky-skin.css";
import "./unslop.css";
import "./quiet.css";
import Header from "@/components/Header";
import LookKeeper from "@/components/LookKeeper";
import { LOOK_SCRIPT } from "@/lib/theme";
import Footer from "@/components/Footer";
import { BottomNav } from "@/components/ClientBits";
import StatusBox from "@/components/StatusBox";
import Outage from "@/components/Outage";
import AppShell from "@/components/AppShell";
import Clarity from "@/components/Clarity";
import { HumanGate } from "@/components/Turnstile";
import { SITE } from "@/lib/site";
import { getCategories, getFacets } from "@/lib/data";
import { getLang } from "@/lib/lang";
import { cookies } from "next/headers";
import { fontVars } from "@/lib/fonts";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  // what students type into Google first, the name last
  title: { default: `Previous Year Question Papers (PYQ) PDF | ${SITE.name}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { siteName: SITE.name, type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  other: { "google-adsense-account": "ca-pub-4079381539032606" }, // Google AdSense: proves this site is ours
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: "#EAF4FE" }; // the app follows Menu → Look, not the phone's dark mode (the script below updates it)


export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const lc = (await cookies()).get("look")?.value;
  const theme = lc === "night" ? "dark" : lc === "day" || lc === "sunset" ? "light" : undefined; // Menu → Look; otherwise set before paint by LOOK_SCRIPT
  const [cats, facets] = await Promise.all([getCategories(), getFacets()]);
  return (
    <html lang={lang === "hi" ? "hi" : "en-IN"} data-theme={theme} data-ui="sky" className={fontVars} suppressHydrationWarning>
      <head>
        {/* picks the sky for page banners before first paint: Menu → Sky choice, else dark theme → night, else the visitor's clock */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        {/* the finder's catalog: start fetching it with the page, not after the scripts have started */}
        <link rel="preload" href="/api/catalog" as="fetch" crossOrigin="anonymous" />
      </head>
      <body>
        <LookKeeper />
        <>
            <a className="skip" href="#content">{lang === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to content"}</a>
            <Header cats={cats} lang={lang} />
            <div id="content" tabIndex={-1}>{children}</div>
            <Footer cats={cats} facets={facets} lang={lang} />
            <BottomNav lang={lang} />
            <AiFab lang={lang} />
            <UploadNotices />
            <PushPrompt lang={lang} />
            <AppShell /><Clarity /><HumanGate /><StatusBox /><Outage />
        </>
      </body>
    </html>
  );
}
