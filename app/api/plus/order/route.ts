import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { plusCookie, plusOf, rzp, rzpReady, settle } from "@/lib/plus";
import { rateHit } from "@/lib/limits";

// GET ?id=order_… — where a checkout stands, asked of Razorpay itself (the student came back from their UPI app, or
// closed the checkout). paid: Plus is switched on here (the same checks as /verify); failed: the last try was declined,
// with Razorpay's reason; pending: nothing final yet. Only the student who made the order can ask.
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
type Pay = { id: string; status: string; created_at: number; error_description?: string | null };

export async function GET(req: Request) {
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in" }, { status: 401, headers: H });
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^order_\w{6,40}$/.test(id) || !rzpReady()) return NextResponse.json({ error: "Bad request" }, { status: 400, headers: H });
  // the page asks every few seconds for half a minute at most; this only stops a runaway loop
  if (!(await rateHit([`plus:check:${uid}`], 3600, 300).catch(() => true))) return NextResponse.json({ state: "pending" }, { headers: H });
  try {
    const [order, pays] = await Promise.all([rzp<{ notes?: { user?: string } }>(`/orders/${id}`), rzp<{ items?: Pay[] }>(`/orders/${id}/payments`)]);
    if (order.notes?.user !== uid) return NextResponse.json({ error: "Not found" }, { status: 404, headers: H });
    const items = (pays.items || []).sort((a, b) => b.created_at - a.created_at);
    const good = items.find((p) => p.status === "captured" || p.status === "authorized");
    if (good) {
      const r = await settle(id, good.id);
      if (r && r.uid === uid) {
        const res = NextResponse.json({ state: "paid", until: r.until, plan: (await plusOf(uid)).plan }, { headers: H });
        res.headers.append("set-cookie", await plusCookie(uid, r.until)); return res;
      }
    }
    if (items[0]?.status === "failed") return NextResponse.json({ state: "failed", reason: items[0].error_description || "" }, { headers: H });
    return NextResponse.json({ state: "pending" }, { headers: H });
  } catch (e) { console.error("plus order check", (e as Error).message); return NextResponse.json({ state: "pending" }, { headers: H }); }
}
