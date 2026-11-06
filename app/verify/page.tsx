import VerifyBox from "@/components/VerifyBox";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";
export const metadata = { title: "Quick check", robots: { index: false } };
export default function VerifyPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = searchParams.next && searchParams.next.startsWith("/") && !searchParams.next.startsWith("//") ? searchParams.next : "/";
  return <VerifyBox lang={getLang()} next={next} />;
}
