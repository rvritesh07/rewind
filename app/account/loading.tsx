import { cookies } from "next/headers";
import { Page, Rows, Title } from "@/components/Skeleton";
import AccountSkeleton, { parseMe } from "@/components/AccountSkeleton";
// signed in (the header menu's rw_me cookie): the profile's own outline; signed out: the sign-in form's
export default async function Loading() {
  const raw = (await cookies()).get("rw_me")?.value, me = raw ? parseMe(raw) ?? { a: "", i: "" } : null;
  return me ? <AccountSkeleton me={me} /> : <Page narrow><Title sub={false} /><Rows n={4} /></Page>;
}
