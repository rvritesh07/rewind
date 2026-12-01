import { NextResponse } from "next/server";
import { hmacHex, same, settle } from "@/lib/plus";

// Razorpay's webhook (payment.captured / order.paid): switches Plus on even if the student closed the tab mid-payment.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(); if (!secret) return new NextResponse(null, { status: 503 });
  const raw = await req.text();
  if (!same(req.headers.get("x-razorpay-signature") || "", await hmacHex(secret, raw))) return new NextResponse(null, { status: 401 });
  const e = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
  const p = e.payload?.payment?.entity;
  if ((e.event === "payment.captured" || e.event === "order.paid") && p?.id && p.order_id) {
    try { await settle(p.order_id, p.id); } catch (err) { console.error("plus hook", (err as Error).message); return new NextResponse(null, { status: 500 }); } // Razorpay retries
  }
  return NextResponse.json({ ok: true });
}
