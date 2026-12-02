import SkyHome from "@/components/sky/SkyHome";

export const dynamic = "force-dynamic";
// one address for the home page in search results (not "/?ref=…" and the like)
export const metadata = { alternates: { canonical: "/" },
  // the card a shared link shows: short, the picture says the rest (the page title stays the long one for Google)
  openGraph: { siteName: "Rewind", type: "website", locale: "en_IN", title: "Rewind · every PYQ paper, free", description: "Boards · Entrance exams · Universities · Govt jobs",
    // set here, the card's own settings replace the site's, so the sky picture (app/opengraph-image) is named again
    images: [{ url: "/opengraph-image", width: 1200, height: 630, type: "image/jpeg", alt: "Rewind — every previous year paper, in one place. Free." }] },
  twitter: { card: "summary_large_image", images: ["/opengraph-image"] } };

// The home page: the Sky design (the Classic design and the style switch were retired).
export default function Home() {
  return <SkyHome />;
}
