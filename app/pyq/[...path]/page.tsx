import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Papers, { generateMetadata as papersMeta } from "@/app/papers/page";
import { getFacetsPacked } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { listPaths } from "@/lib/listPath";

// A board, course or subject list at its readable address (/pyq/skmu/bca): the same page as /papers?body=…&program=…
// (which now moves here for good). Other picks (year, session, a search) keep the /papers address.
export const dynamic = "force-dynamic";
type P = { params: Promise<{ path: string[] }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> };
async function resolve(props: P) {
  const [{ path }, sp] = await Promise.all([props.params, props.searchParams]);
  const ids = listPaths(unpackFacets(await getFacetsPacked())).ids(path.map((s) => decodeURIComponent(s).toLowerCase()));
  return ids ? { ...sp, ...ids, _clean: "1" } : null;
}
export async function generateMetadata(props: P): Promise<Metadata> {
  const sp = await resolve(props); if (!sp) return { title: "Not found" };
  return papersMeta({ searchParams: Promise.resolve(sp) });
}
export default async function PyqList(props: P) {
  const sp = await resolve(props); if (!sp) notFound();
  return Papers({ searchParams: Promise.resolve(sp) });
}
