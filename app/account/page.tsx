import { cookies } from "next/headers";
import Account from "@/components/Account";
import { parseMe } from "@/components/AccountSkeleton";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in or create an account", robots: { index: false } };

// "Continue with Google" shows when Rewind's own Google sign-in is set up (components/GoogleSignIn)
export default async function AccountPage(props: { searchParams: Promise<{ mode?: string }> }) {
  const searchParams = await props.searchParams;
  const mode = searchParams.mode === "signin" ? "signin" : "signup";
  const raw = (await cookies()).get("rw_me")?.value, me = raw ? parseMe(raw) ?? { a: "", i: "" } : null;
  return <Account lang={await getLang()} google={Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID)} mode={mode} signedIn={!!me} me={me} />;
}
