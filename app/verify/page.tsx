import VerifyBox from "@/components/VerifyBox";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";
export const metadata = { title: "Quick check", robots: { index: false } };
export default async function VerifyPage(props: { searchParams: Promise<{ next?: string }> }) {
  const searchParams = await props.searchParams;
  const next = searchParams.next && searchParams.next.startsWith("/") && !searchParams.next.startsWith("//") ? searchParams.next : "/";
  return <VerifyBox lang={await getLang()} next={next} />;
}
