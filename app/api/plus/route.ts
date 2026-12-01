import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { isFullRole, roleOfId } from "@/lib/roles";
import { planOf, plusCookie, plusOf, rzp, rzpKeyId, rzpReady, rzpTest } from "@/lib/plus";
import { rateHit } from "@/lib/limits";
import { PLUS_ON, SITE } from "@/lib/site";

// GET — the signed-in student's Plus end date (and the cookie downloads use). POST {plan} — a Razorpay order to pay.
// Until Plus opens (PLUS_ON), or while the keys are test keys, only the team can make orders.
export const dynamic = "force-dynamic";
const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const uid = await userOf(req); if (!uid) return no("Sign in", 401);
  const { until, plan } = await plusOf(uid);
  const res = NextResponse.json(until > Date.now() ? { until, plan } : { until: 0 }, { headers: { "cache-control": "no-store" } });
  if (until > Date.now()) res.headers.append("set-cookie", await plusCookie(uid, until));
  return res;
}

export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return no("Sign in to get Plus.", 401);
  const plan = planOf(((await req.json().catch(() => ({}))) as { plan?: string }).plan); if (!plan) return no("Pick a plan.", 400);
  if (!rzpReady()) return no("Plus isn't open yet.", 503);
  if ((rzpTest() || !PLUS_ON) && !isFullRole(await roleOfId(uid))) return no("Plus isn't open yet.", 403);
  if (!(await rateHit([`plus:order:${uid}`], 3600, 20).catch(() => true))) return no("Too many tries. Please wait a bit.", 429);
  try {
    const o = await rzp<{ id: string; amount: number }>("/orders", { amount: plan.price * 100, currency: "INR", receipt: `plus_${Date.now().toString(36)}`, notes: { user: uid, plan: plan.id } });
    return NextResponse.json({ order: o.id, amount: o.amount, key: rzpKeyId(), name: SITE.name, plan: plan.name }, { headers: { "cache-control": "no-store" } });
  } catch (e) { console.error("plus order", (e as Error).message); return no("Payments are busy. Please try again.", 502); }
}
