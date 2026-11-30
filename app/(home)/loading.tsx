import { HomeHero } from "@/components/sky/SkyHome";
import { getLang } from "@/lib/lang";
// While Home loads: the same sky, headline and search window (no live grass yet), so nothing changes shape or colour
// when the page arrives.
export default async function Loading() {
  return <main className="sky-home" aria-busy="true"><HomeHero lang={await getLang()} still /></main>;
}
