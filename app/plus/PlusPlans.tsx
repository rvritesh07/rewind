"use client";
// The plans and the Razorpay checkout. Signed out → sign in first. Before Plus opens (PLUS_ON off) the buttons say
// "Coming soon"; the team can still try the checkout with test keys at /plus?try=1.
// On Plus: the plan you have shows as "Current plan"; with the exam pass the monthly plan is hidden (it's the longer one).
import { useCallback, useEffect, useState } from "react";
import { auth } from "@/lib/authClient";
import { savePlus, usePlus } from "@/lib/plusClient";
import { PLANS, PLUS_ON, type PlanId } from "@/lib/site";
import Confetti from "@/components/Confetti";

type Rzp = { open: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => Rzp } }

const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const LATE = "We couldn't confirm the payment yet. If money was taken, Plus switches on within a few minutes.";
let script: Promise<void> | null = null;
const loadCheckout = () => (script ??= new Promise<void>((ok, bad) => {
  const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.async = true;
  s.onload = () => ok(); s.onerror = () => { script = null; bad(new Error("checkout")); }; document.head.appendChild(s);
}));
async function signedIn() { const s = (await auth.getSession()).data.session; return s ? { token: s.access_token, email: s.user.email, uid: s.user.id } : null; }

const Check = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function PlusPlans() {
  const plus = usePlus(true); // fresh on this page
  const [open, setOpen] = useState(PLUS_ON);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [msg, setMsg] = useState("");
  const [won, setWon] = useState<number | null>(null); // just paid: until
  const [party, setParty] = useState(false);
  const stop = useCallback(() => setParty(false), []);

  useEffect(() => { if (!PLUS_ON && new URLSearchParams(location.search).has("try")) setOpen(true); }, []);

  const buy = async (plan: PlanId) => {
    if (busy) return; setMsg("");
    const me = await signedIn();
    if (!me) { location.href = `/account?mode=signin&next=${encodeURIComponent(location.pathname + location.search)}`; return; }
    setBusy(plan);
    try {
      const [r] = await Promise.all([fetch("/api/plus", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${me.token}` }, body: JSON.stringify({ plan }) }), loadCheckout()]);
      const o = (await r.json()) as { order?: string; amount?: number; key?: string; name?: string; plan?: string; error?: string };
      if (!r.ok || !o.order || !window.Razorpay) throw new Error(o.error || "Payments are busy. Please try again.");
      const rzp = new window.Razorpay({
        key: o.key, order_id: o.order, amount: o.amount, currency: "INR", name: o.name, description: `Plus · ${o.plan}`,
        prefill: { email: me.email }, theme: { color: "#2F6BEA" }, modal: { ondismiss: () => setBusy(null) },
        handler: async (p: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const v = await fetch("/api/plus/verify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${me.token}` }, body: JSON.stringify({ order: p.razorpay_order_id, payment: p.razorpay_payment_id, signature: p.razorpay_signature }) });
            const j = (await v.json()) as { until?: number; plan?: string | null; error?: string };
            if (v.ok && j.until) { savePlus(me.uid, { until: j.until, plan: j.plan ?? plan }); setWon(j.until); setParty(true); }
            else setMsg(j.error || LATE);
          } catch { setMsg(LATE); } finally { setBusy(null); }
        },
      });
      rzp.on("payment.failed", (e) => setMsg(e.error?.description || "Payment failed. No money was taken."));
      rzp.open();
    } catch (e) { setMsg((e as Error).message === "checkout" ? "Checkout didn't load. Check your connection and try again." : (e as Error).message); setBusy(null); }
  };

  const plans = PLANS.filter((p) => !(plus?.plan === "exam" && p.id === "month"));
  return (
    <>
      {plus && (
        <div className="px-status" role="status">
          <span className="plus-chip">Plus</span>
          <div><b>{plus.plan === "exam" ? "Exam pass" : "Monthly"} is active</b><small>Until {day(plus.until)}</small></div>
        </div>
      )}
      <ul className={`plans n${plans.length}`}>{plans.map((p) => {
        const mine = plus?.plan === p.id;
        return (
          <li key={p.id} className={`plan${p.best ? " best" : ""}${mine ? " mine" : ""}`}>
            {mine ? <span className="plan-tag on">Your plan</span> : p.best && <span className="plan-tag">Exam season</span>}
            <b className="plan-name">{p.name}</b>
            <p className="plan-price"><strong>₹{p.price}</strong><span>{p.per}</span></p>
            <small>{plus && !mine ? "Adds 3 months after your current plan." : p.note}</small>
            {mine
              ? <button type="button" className="plan-go cur" aria-disabled="true" onClick={() => setMsg(`Your ${p.name} plan is already active until ${day(plus.until)}.`)}>{Check}Current plan</button>
              : <button type="button" className="plan-go" disabled={!open || !!busy} aria-busy={busy === p.id} onClick={() => buy(p.id)}>
                  {!open ? "Coming soon" : busy === p.id ? "Opening…" : plus ? "Upgrade to Exam pass" : `Get ${p.name}`}
                </button>}
          </li>);
      })}</ul>
      {msg && <p className="px-msg" role="alert">{msg}</p>}

      {party && <Confetti onDone={stop} />}
      {won && (
        <div className="px-done" role="dialog" aria-modal="true" aria-labelledby="px-done-h" onClick={() => setWon(null)}>
          <div className="px-card" onClick={(e) => e.stopPropagation()}>
            <span className="px-tick" aria-hidden="true">{Check}</span>
            <h2 id="px-done-h">You&apos;re on Plus</h2>
            <p>No ads and no daily limits until {day(won)}.</p>
            <a className="plan-go" href="/">Start studying</a>
            <button type="button" className="px-later" onClick={() => setWon(null)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
