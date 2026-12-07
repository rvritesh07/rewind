import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { TEAM_COOKIE, teamPassOk } from "@/lib/teamPass";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
// Without the team's cookie (lib/teamPass) this is the site's ordinary "page not found": no sign-in form to find.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await teamPassOk((await cookies()).get(TEAM_COOKIE)?.value))) notFound();
  return children;
}
