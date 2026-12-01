import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { hmacHex, plusCookie, plusOf, rzpReady, same, settle } from "@/lib/plus";

// POST {order, payment, signature} — right after checkout. The signature proves the browser's answer came from Razorpay;
// the payment itself is then checked with Razorpay before Plus switches on.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { order?: string; payment?: string; signature?: string };
  const order = String(b.order || ""), pay = String(b.payment || ""), sig = String(b.signature || "");
  if (!/^order_\w{6,40}$/.test(order) || !/^pay_\w{6,40}$/.test(pay) || !/^[0-9a-f]{64}$/.test(sig) || !rzpReady()) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (!same(sig, await hmacHex((process.env.RAZORPAY_KEY_SECRET || "").trim(), `${order}|${pay}`))) return NextResponse.json({ error: "Payment not verified" }, { status: 400 });
  try {
    const r = await settle(order, pay);
    if (!r || r.uid !== uid) return NextResponse.json({ error: "Payment not verified" }, { status: 400 });
    const res = NextResponse.json({ until: r.until, plan: (await plusOf(uid)).plan }, { headers: { "cache-control": "no-store" } });
    res.headers.append("set-cookie", await plusCookie(uid, r.until)); return res;
  } catch (e) { console.error("plus verify", (e as Error).message); return NextResponse.json({ error: "Couldn't confirm the payment yet. If money was taken, Plus switches on within minutes." }, { status: 502 }); }
}
