"use client";
// The plans and the Razorpay checkout. Signed out → sign in first. Before Plus opens (PLUS_ON off) the buttons say
// "Coming soon"; the team can still try the checkout with test keys at /plus?try=1.
// On Plus: the plan you have shows as "Current plan"; with the exam pass the monthly plan is hidden (it's the longer one).
// After a UPI app (or closing the checkout), the page asks Razorpay where the payment stands for a short while, like
// shopping apps do: paid → Plus switches on; declined → "Payment failed" with Try again; nothing yet → a calm note.
import { useEffect, useRef, useState } from "react";
import { auth } from "@/lib/authClient";
import { savePlus, usePlus } from "@/lib/plusClient";
import { track } from "@/lib/track";
import { PLANS, PLUS_ON, type PlanId } from "@/lib/site";
import { ADS_ON, FREE } from "@/lib/passRule";

type Rzp = { open: () => void; close: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void };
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
const Yes = <span role="img" aria-label="Yes">{Check}</span>, No = <span role="img" aria-label="No">–</span>;
// what's the same for everyone comes first. "No ads" only once there are ads (lib/passRule ADS_ON)
const ROWS: [string, React.ReactNode, React.ReactNode][] = [
  ["Read every paper", Yes, Yes],
  ["Downloads", `${FREE.dl} a day`, "Unlimited"],
  ["Papers with Revi", `${FREE.revi} a day`, "Unlimited"],
  ...(ADS_ON ? [["No ads", No, Yes] as [string, React.ReactNode, React.ReactNode]] : []),
  ["Badge on your name", No, Yes],
];

export default function PlusPlans() {
  const plus = usePlus(true); // fresh on this page
  const [open, setOpen] = useState(PLUS_ON);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [msg, setMsg] = useState("");
  // the checkout in progress, and what the page shows while it checks: "checking", or a declined payment's reason
  const live = useRef<{ order: string; token: string; uid: string; plan: PlanId; rzp: Rzp; done: boolean; polling: boolean; shown: boolean } | null>(null);
  const [check, setCheck] = useState<{ plan: PlanId; state: "checking" | "failed"; reason?: string } | null>(null);

  const finish = () => { const l = live.current; if (l) { l.done = true; try { l.rzp.close(); } catch { /* already closed */ } } live.current = null; setBusy(null); };
  const failed = (plan: PlanId, reason?: string) => { finish(); setCheck({ plan, state: "failed", reason }); };
  // asks every 2.5 s for about 25 s. `shown`: the checkout was closed, so the student waits on our screen
  const poll = async (shown: boolean) => {
    const l = live.current; if (!l || l.done) return;
    if (shown && !l.shown) { l.shown = true; setCheck({ plan: l.plan, state: "checking" }); }
    if (l.polling) return; l.polling = true;
    for (let i = 0; i < 10 && !l.done; i++) {
      const j = await fetch(`/api/plus/order?id=${encodeURIComponent(l.order)}`, { headers: { authorization: `Bearer ${l.token}` }, cache: "no-store" }).then((r) => r.json()).catch(() => ({})) as { state?: string; until?: number; plan?: string | null; reason?: string };
      if (l.done) return;
      if (j.state === "paid" && j.until) { finish(); setCheck(null); savePlus(l.uid, { until: j.until, plan: j.plan ?? l.plan }); return; } // PlusCheer celebrates
      if (j.state === "failed") { failed(l.plan, j.reason); return; }
      await new Promise((r) => setTimeout(r, 2500));
    }
    l.polling = false;
    if (live.current === l && l.shown) { finish(); setCheck(null); setMsg(LATE); } // nothing final: the webhook still switches Plus on if it was paid
  };
  // coming back from the UPI app while the checkout is open: check at once instead of waiting on Razorpay's screen
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible" && live.current && !live.current.done) void poll(false); };
    document.addEventListener("visibilitychange", back); return () => document.removeEventListener("visibilitychange", back);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!PLUS_ON && new URLSearchParams(location.search).has("try")) setOpen(true); }, []);

  const buy = async (plan: PlanId) => {
    if (busy) return; setMsg(""); setCheck(null);
    const me = await signedIn();
    if (!me) { const q = new URLSearchParams(location.search); q.set("plan", plan); location.href = `/account?mode=signin&next=${encodeURIComponent(`${location.pathname}?${q}`)}`; return; } // back with the same amount picked
    setBusy(plan);
    try {
      const [r] = await Promise.all([fetch("/api/plus", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${me.token}` }, body: JSON.stringify({ plan }) }), loadCheckout()]);
      const o = (await r.json()) as { order?: string; amount?: number; key?: string; name?: string; plan?: string; error?: string };
      if (!r.ok || !o.order || !window.Razorpay) throw new Error(o.error || "Payments are busy. Please try again.");
      const rzp = new window.Razorpay({
        key: o.key, order_id: o.order, amount: o.amount, currency: "INR", name: o.name, description: `Plus · ${o.plan}`,
        prefill: { email: me.email }, theme: { color: "#16181D" },
        // closed without finishing: it may still have gone through (or been declined) in the UPI app, so look before giving up
        modal: { ondismiss: () => void poll(true) },
        handler: async (p: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          if (live.current) live.current.done = true; live.current = null;
          try {
            const v = await fetch("/api/plus/verify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${me.token}` }, body: JSON.stringify({ order: p.razorpay_order_id, payment: p.razorpay_payment_id, signature: p.razorpay_signature }) });
            const j = (await v.json()) as { until?: number; plan?: string | null; error?: string };
            if (v.ok && j.until) { savePlus(me.uid, { until: j.until, plan: j.plan ?? plan }); } // the celebration (PlusCheer) takes it from here
            else setMsg(j.error || LATE);
          } catch { setMsg(LATE); } finally { setBusy(null); }
        },
      });
      rzp.on("payment.failed", (e) => failed(plan, e.error?.description));
      live.current = { order: o.order, token: me.token, uid: me.uid, plan, rzp, done: false, polling: false, shown: false };
      rzp.open(); track("checkout");
    } catch (e) { setMsg((e as Error).message === "checkout" ? "Checkout didn't load. Check your connection and try again." : (e as Error).message); setBusy(null); }
  };

  const plans = PLANS.filter((p) => !(plus?.plan === "exam" && p.id === "month"));
  // one plan picked at a time (both on screen at once), one button for it: the exam pass to start with, or the plan
  // you don't have yet
  const [pick, setPick] = useState<PlanId>("exam");
  useEffect(() => { if (plus?.plan === "exam") setPick("exam"); }, [plus?.plan]);
  // a button that said ₹29 opens with ₹29 picked
  useEffect(() => { track("plus"); if (new URLSearchParams(location.search).get("plan") === "month") setPick("month"); }, []);
  const sel = plans.find((p) => p.id === pick) || plans[0];
  const mine = plus?.plan === sel.id;
  const save = PLANS[0].price * 3 - PLANS[1].price;
  return (
    <div className="px-buy">
      <header className="px-say">
        {plus ? <><h1>Thank you</h1><p>You have Rewind Plus until <span className="nw">{day(plus.until)}</span>.</p></>
          : <><h1>Keep Rewind free</h1><p>A student built it alone.<br />Your support pays for the servers.</p></>}
      </header>
      {plans.length > 1 && <div className="plans" role="radiogroup" aria-label="Choose how long">{plans.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={p.id === sel.id} className="plan" onClick={() => setPick(p.id)}>
          <i aria-hidden="true" /><b>{p.id === "exam" ? "3 months" : "1 month"}</b><small>{plus?.plan === p.id ? "Yours now" : p.id === "exam" && !plus ? `Save ₹${save}` : ""}</small><strong>₹{p.price}</strong>
        </button>))}</div>}
      {mine
        ? <button type="button" className="plan-go cur" aria-disabled="true" onClick={() => setMsg(`Your ${sel.name} plan is already active until ${day(plus!.until)}.`)}>Current plan</button>
        : <button type="button" className="plan-go" disabled={!open || !!busy} aria-busy={busy === sel.id} onClick={() => buy(sel.id)}>
            {!open ? "Coming soon" : busy === sel.id ? "Opening…" : plus ? `Add 3 months for ₹${sel.price}` : `Support with ₹${sel.price}`}
          </button>}
      <p className="plan-note">{plus && !mine ? "Starts when your current plan ends." : "One payment. Never renews."}</p>
      <table className="px-table"><thead><tr><th><span className="sr">What you get</span></th><th scope="col">Free</th><th scope="col">Plus</th></tr></thead>
        <tbody>{ROWS.map(([t, free, paid]) => <tr key={t}><th scope="row">{t}</th><td>{free}</td><td>{paid}</td></tr>)}</tbody></table>
      {msg && <p className="px-msg" role="alert">{msg}</p>}
      {check && <div className="px-check" role="dialog" aria-modal="true" aria-labelledby="pxc-h" onKeyDown={(e) => { if (e.key === "Escape" && check.state === "failed") setCheck(null); }}>
        <div className="px-check-card">
          {check.state === "checking" ? <>
            <span className="px-spin" aria-hidden="true" />
            <h2 id="pxc-h">Checking your payment…</h2>
            <p>This takes a few seconds. Please don&apos;t close this page.</p>
          </> : <>
            <span className="px-fail" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M7 7l10 10M17 7 7 17" /></svg></span>
            <h2 id="pxc-h">Payment failed</h2>
            <p>{check.reason ? `${check.reason.replace(/\.?$/, ".")} ` : ""}No money was taken. If any was, it comes back to you on its own.</p>
            <div className="px-check-acts">
              <button type="button" className="plan-go" autoFocus onClick={() => { const p = check.plan; setCheck(null); void buy(p); }}>Try again</button>
              <button type="button" className="px-check-x" onClick={() => setCheck(null)}>Not now</button>
            </div>
          </>}
        </div>
      </div>}
    </div>
  );
}
