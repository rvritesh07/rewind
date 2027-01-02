import { Suspense } from "react";
import Script from "next/script";
import { ldJson } from "@/lib/ld";
import type { Metadata, Viewport } from "next";
import AiFab from "@/components/AiFab";
import UploadNotices from "@/components/UploadNotices";
import PushPrompt from "@/components/PushPrompt";
import "./globals.css";
import "./sky-skin.css";
import "./unslop.css";
import "./quiet.css";
import "./rewind.css"; // the yellow redesign, loaded last
import Header from "@/components/Header";
import LookKeeper from "@/components/LookKeeper";
import { LOOK_SCRIPT } from "@/lib/theme";
import Footer from "@/components/Footer";
import { BottomNav } from "@/components/ClientBits";
import StatusBox from "@/components/StatusBox";
import ErrorReport from "@/components/ErrorReport";
import Track from "@/components/Track";
import AskRating from "@/components/AskRating";
import RouteVeil from "@/components/RouteVeil";
import Outage from "@/components/Outage";
import AppShell from "@/components/AppShell";
import Clarity from "@/components/Clarity";
import { HumanGate } from "@/components/Turnstile";
import { SITE } from "@/lib/site";
import { getCategories } from "@/lib/data";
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
  // Google shows the site's icon next to its results: it looks for /favicon.ico and an icon of at least 48 px
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icons/icon-48.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  other: { "google-adsense-account": "ca-pub-4079381539032606" }, // Google AdSense: proves this site is ours
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: "#EAF4FE" }; // the app follows Menu → Look, not the phone's dark mode (the script below updates it)


export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const lc = (await cookies()).get("look")?.value;
  const theme = lc === "night" ? "dark" : lc === "day" || lc === "sunset" ? "light" : undefined; // Menu → Look; otherwise set before paint by LOOK_SCRIPT
  const cats = await getCategories(); // the footer no longer needs the facets, so no page pays for them any more
  return (
    <html lang={lang === "hi" ? "hi" : "en-IN"} data-theme={theme} data-ui="sky" className={fontVars} suppressHydrationWarning>
      <head>
        {/* picks the sky for page banners before first paint: Menu → Sky choice, else dark theme → night, else the visitor's clock */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        {/* for Google: the site's name and logo (its results and knowledge panel use these) */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([
          { "@type": "WebSite", name: SITE.name, alternateName: "Rewind PYQ", url: SITE.url },
          { "@type": "Organization", name: SITE.name, url: SITE.url, logo: `${SITE.url}/icons/icon-512.png`, image: `${SITE.url}/opengraph-image`, sameAs: [SITE.instagram], email: SITE.email },
        ]) }} />
      </head>
      <body>
        <LookKeeper />
        <>
            <a className="skip" href="#content">{lang === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to content"}</a>
            <Header cats={cats} lang={lang} />
            <div id="content" tabIndex={-1}>{children}</div>
            <Footer lang={lang} />
            <BottomNav lang={lang} />
            <AiFab lang={lang} />
            <UploadNotices />
            <PushPrompt lang={lang} />
            {/* Google AdSense: no ads until Google approves the site (app/privacy says it loads). Last, because it adds to the
                page, and doing that while React starts up made React draw the whole page again */}
            <Script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4079381539032606" crossOrigin="anonymous" strategy="lazyOnload" />
            <AppShell /><Track /><Clarity /><ErrorReport /><AskRating lang={lang} /><Suspense fallback={null}><RouteVeil /></Suspense><HumanGate /><StatusBox /><Outage />
        </>
      </body>
    </html>
  );
}
