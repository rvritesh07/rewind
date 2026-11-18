import SkyHome from "@/components/sky/SkyHome";

export const dynamic = "force-dynamic";

// The home page: the Sky design (the Classic design and the style switch were retired).
// "?hero=calm" shows the new calm hero (drawn by the page, no loading swaps) so it can be tried before it replaces the live one.
export default function Home({ searchParams }: { searchParams: { hero?: string } }) {
  return <SkyHome calm={searchParams.hero === "calm"} />;
}
