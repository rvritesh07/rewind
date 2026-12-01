import { NextResponse } from "next/server";
import { hmacHex, revoke, same, settle } from "@/lib/plus";

// Razorpay's webhook. Paid (payment.captured / order.paid): switches Plus on even if the student closed the tab mid-
// payment. Refunded in full (refund.created / refund.processed) or a dispute lost (payment.dispute.lost): that payment's
// Plus time ends at once. Every message is signed; each one is checked again with Razorpay before anything changes.
export const dynamic = "force-dynamic";
type Ent = { id?: string; order_id?: string; payment_id?: string };
export async function POST(req: Request) {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(); if (!secret) return new NextResponse(null, { status: 503 });
  const raw = await req.text();
  if (!same(req.headers.get("x-razorpay-signature") || "", await hmacHex(secret, raw))) return new NextResponse(null, { status: 401 });
  const e = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: Ent }; refund?: { entity?: Ent }; dispute?: { entity?: Ent } } };
  const pay = e.payload?.payment?.entity, ev = e.event || "";
  try {
    if ((ev === "payment.captured" || ev === "order.paid") && pay?.id && pay.order_id) await settle(pay.order_id, pay.id);
    else if (ev === "refund.created" || ev === "refund.processed") { const id = e.payload?.refund?.entity?.payment_id || pay?.id; if (id) await revoke(id, "refund"); }
    else if (ev === "payment.dispute.lost") { const id = e.payload?.dispute?.entity?.payment_id || pay?.id; if (id) await revoke(id, "dispute"); }
  } catch (err) { console.error("plus hook", ev, (err as Error).message); return new NextResponse(null, { status: 500 }); } // Razorpay retries
  return NextResponse.json({ ok: true });
}
