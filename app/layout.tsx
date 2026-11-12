import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./sky-skin.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { BottomNav } from "@/components/ClientBits";
import AppShell from "@/components/AppShell";
import { HumanGate } from "@/components/Turnstile";
import { SITE } from "@/lib/site";
import { isConfigured } from "@/lib/supabase";
import { getCategories, getFacets } from "@/lib/data";
import { getLang } from "@/lib/lang";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — Previous Year Question Papers (PYQ) PDF`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { siteName: SITE.name, type: "website", locale: "en_IN" },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#EAF4FE" }, { media: "(prefers-color-scheme: dark)", color: "#0D1224" }] };

const FONTS = "https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,600&family=Geist:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Mukta:wght@400;600;700&family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Inter:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&family=Tinos:ital,wght@0,400;0,700;1,400&family=Noto+Serif+Devanagari:wght@400;700&display=swap";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = getLang();
  const tc = cookies().get("theme")?.value;
  const theme = tc === "dark" || tc === "light" ? tc : undefined;
  const uiPick = cookies().get("ui")?.value;
  const ui = uiPick === "classic" || uiPick === "sky" ? uiPick : process.env.NEXT_PUBLIC_UI === "classic" ? "classic" : "sky";
  const [cats, facets] = await Promise.all([getCategories(), getFacets()]);
  const share = `https://wa.me/?text=${encodeURIComponent(`Free previous year question papers: ${SITE.url}`)}`;
  return (
    <html lang={lang === "hi" ? "hi" : "en-IN"} data-theme={theme} data-ui={ui} suppressHydrationWarning>
      <head>
        {/* picks the sky for page banners before first paint: Menu → Sky choice, else dark theme → night, else the visitor's clock */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var d=document.documentElement,m=document.cookie.match(/(?:^|; )sky=(day|sunset|night)/),s;if(m)s=m[1];else{var t=d.dataset.theme;if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))s="night";else{var h=new Date().getHours();s=h>=19||h<5?"night":h>=17?"sunset":"day"}}d.dataset.sky=s}catch(e){}})();` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Fonts load without holding up the first paint: text shows at once in a fallback face and swaps when the font
            arrives (display=swap). Source Serif 4 is asked for once (it was listed twice). */}
        <link rel="preload" as="style" href={FONTS} />
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(FONTS)};document.head.appendChild(l)})();` }} />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <noscript><link rel="stylesheet" href={FONTS} /></noscript>
      </head>
      <body>
        {isConfigured ? (
          <>
            <Header cats={cats} lang={lang} />
            {children}
            <Footer cats={cats} facets={facets} lang={lang} />
            <BottomNav lang={lang} shareUrl={share} />
            <AppShell /><HumanGate />
          </>
        ) : (
          <main className="wrap"><div className="setup-box">
            <h1>Connect your database</h1>
            <p>Rewind reads every board, course, subject and paper from Supabase. Add these environment variables and restart:</p>
            <ul><li><code>NEXT_PUBLIC_SUPABASE_URL</code></li><li><code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code></li><li><code>NEXT_PUBLIC_SITE_URL</code></li></ul>
            <p>Then run <code>supabase/schema.sql</code> once and add your data from <code>/admin</code>. Full steps are in the README.</p>
          </div></main>
        )}
      </body>
    </html>
  );
}
