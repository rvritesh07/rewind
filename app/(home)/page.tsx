import SkyHome from "@/components/sky/SkyHome";

export const dynamic = "force-dynamic";
// one address for the home page in search results (not "/?ref=…" and the like)
export const metadata = { alternates: { canonical: "/" } };

// The home page: the Sky design (the Classic design and the style switch were retired).
export default function Home() {
  return <SkyHome />;
}
