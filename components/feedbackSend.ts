// The signed-in student's token for feedback (so a report can be tied to an account), or nothing.
import { auth } from "@/lib/authClient";
export async function authHeader(): Promise<Record<string, string>> {
  const t = (await auth.getSession()).data.session?.access_token;
  return t ? { authorization: `Bearer ${t}` } : {};
}
