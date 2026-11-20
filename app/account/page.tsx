import { cookies } from "next/headers";
import Account from "@/components/Account";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in or create an account", robots: { index: false } };

// Which sign-in options are switched on in Supabase (public endpoint), so the page only shows buttons that work.
async function authSettings(): Promise<{ google: boolean; autoconfirm: boolean }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { google: false, autoconfirm: false };
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, next: { revalidate: 300 } });
    const s = await r.json();
    return { google: Boolean(s?.external?.google), autoconfirm: Boolean(s?.mailer_autoconfirm) };
  } catch { return { google: false, autoconfirm: false }; }
}

export default async function AccountPage({ searchParams }: { searchParams: { mode?: string } }) {
  const s = await authSettings();
  const mode = searchParams.mode === "signin" ? "signin" : "signup";
  return <Account lang={getLang()} google={s.google} autoconfirm={s.autoconfirm} mode={mode} signedIn={!!cookies().get("rw_me")?.value} />;
}
