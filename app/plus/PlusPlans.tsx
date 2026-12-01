"use client";
// The two plans and the Razorpay checkout. Signed out → sign in first. Before Plus opens (PLUS_ON off) the buttons say
// "Coming soon"; the team can still try the checkout with test keys at /plus?try=1.
import { useEffect, useState } from "react";
import { auth } from "@/lib/authClient";
import { PLANS, PLUS_ON, type PlanId } from "@/lib/site";

type Rzp = { open: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => Rzp } }

const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
let script: Promise<void> | null = null;
const loadCheckout = () => (script ??= new Promise<void>((ok, bad) => {
  const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.async = true;
  s.onload = () => ok(); s.onerror = () => { script = null; bad(new Error("checkout")); }; document.head.appendChild(s);
}));
async function bearer() { const s = (await auth.getSession()).data.session; return s ? { token: s.access_token, email: s.user.email } : null; }

export default function PlusPlans() {
  const [open, setOpen] = useState(PLUS_ON);
  const [until, setUntil] = useState(0);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!PLUS_ON && new URLSearchParams(location.search).has("try")) setOpen(true);
    void bearer().then(async (b) => {
      if (!b) return;
      const r = await fetch("/api/plus", { headers: { authorization: `Bearer ${b.token}` } }).catch(() => null);
      if (r?.ok) setUntil(((await r.json()) as { until: number }).until);
    });
  }, []);

  const buy = async (plan: PlanId) => {
    if (busy) return; setMsg("");
    const b = await bearer();
    if (!b) { location.href = `/account?mode=signin&next=${encodeURIComponent(location.pathname + location.search)}`; return; }
    setBusy(plan);
    try {
      const [r] = await Promise.all([fetch("/api/plus", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${b.token}` }, body: JSON.stringify({ plan }) }), loadCheckout()]);
      const o = (await r.json()) as { order?: string; amount?: number; key?: string; name?: string; plan?: string; error?: string };
      if (!r.ok || !o.order || !window.Razorpay) throw new Error(o.error || "Payments are busy. Please try again.");
      const rzp = new window.Razorpay({
        key: o.key, order_id: o.order, amount: o.amount, currency: "INR", name: o.name, description: `Plus · ${o.plan}`,
        prefill: { email: b.email }, theme: { color: "#2F6BEA" },
        modal: { ondismiss: () => setBusy(null) },
        handler: async (p: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const v = await fetch("/api/plus/verify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${b.token}` }, body: JSON.stringify({ order: p.razorpay_order_id, payment: p.razorpay_payment_id, signature: p.razorpay_signature }) });
            const j = (await v.json()) as { until?: number; error?: string };
            if (v.ok && j.until) setUntil(j.until); else setMsg(j.error || "Couldn't confirm the payment yet. If money was taken, Plus switches on within minutes.");
          } catch { setMsg("Couldn't confirm the payment yet. If money was taken, Plus switches on within minutes."); }
          finally { setBusy(null); }
        },
      });
      rzp.on("payment.failed", (e) => setMsg(e.error?.description || "Payment failed. No money was taken."));
      rzp.open();
    } catch (e) { setMsg((e as Error).message === "checkout" ? "Checkout didn't load. Check your connection." : (e as Error).message); setBusy(null); }
  };

  return (
    <>
      {until > Date.now() && <p className="plus-on" role="status"><b>You&apos;re on Plus</b> till {day(until)}</p>}
      <ul className="plans">{PLANS.map((p) => (
        <li key={p.id} className={`plan${p.best ? " best" : ""}`}>
          {p.best && <span className="plan-tag">Exam season</span>}
          <b className="plan-name">{p.name}</b>
          <p className="plan-price"><strong>₹{p.price}</strong><span>{p.per}</span></p>
          <small>{p.note}</small>
          <button type="button" className="plan-go" disabled={!open || !!busy} aria-busy={busy === p.id} onClick={() => buy(p.id)}>
            {!open ? "Coming soon" : busy === p.id ? "Opening…" : until > Date.now() ? "Add time" : `Get ${p.name}`}
          </button>
        </li>))}
      </ul>
      {msg && <p className="plus-msg" role="alert">{msg}</p>}
    </>
  );
}
