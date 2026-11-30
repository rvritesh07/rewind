import SavedList from "@/components/SavedList";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";
export const metadata = { title: "Saved papers", robots: { index: false } };
export default async function SavedPage() { return <SavedList lang={await getLang()} />; }
