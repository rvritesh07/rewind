"use client";
// Pick an amount → pay with any UPI app (one tap on phones, QR on laptops) or PayPal from abroad.
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

const AMOUNTS = [29, 49, 99, 199, 499];
const USD = [3, 5, 10, 25];

export default function Donate({ lang, upi, upiName, paypal, merchant = false }: { lang: Lang; upi: string; upiName: string; paypal: string; merchant?: boolean }) {
  const hi = lang === "hi";
  const [amt, setAmt] = useState(49); const [custom, setCustom] = useState(""); const [usd, setUsd] = useState(5);
  const [qr, setQr] = useState(""); const [copied, setCopied] = useState(false);
  const value = custom ? Math.max(1, Math.min(100000, Math.round(Number(custom) || 0))) : amt;
  const link = upi ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(upiName)}&am=${value}&cu=INR&tn=${encodeURIComponent("Support Rewind")}` : "";
  useEffect(() => {
    if (!link) return; let live = true;
    import("qrcode").then((Q) => Q.toDataURL(link, { margin: 1, width: 240, color: { dark: "#0E2240", light: "#ffffff" } })).then((d) => { if (live) setQr(d); }).catch(() => {});
    return () => { live = false; };
  }, [link]);
  const copy = async () => { try { await navigator.clipboard.writeText(upi); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };

  return (
    <div className="dn">
      {upi && <section className="dn-card">
        <h2>{hi ? "UPI से दें" : "Give with UPI"}</h2>
        <div className="dn-amts" role="group" aria-label={hi ? "राशि" : "Amount"}>
          {AMOUNTS.map((a) => <button key={a} type="button" aria-pressed={!custom && amt === a} onClick={() => { setAmt(a); setCustom(""); }}>₹{a}</button>)}
          <label className="dn-custom"><span>₹</span><input inputMode="numeric" placeholder={hi ? "अन्य" : "Other"} aria-label={hi ? "अपनी राशि" : "Other amount"} value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
        </div>
        {/* phone or computer is decided by CSS (pointer type), so the first paint already has the right block — no jump */}
        <div className="dn-onphone">
          {merchant ? <a className="btn dn-pay" href={link}>{hi ? `₹${value} दें` : `Give ₹${value}`}</a> : (
            // Personal UPI IDs: GPay/PhonePe flag one-tap links from websites (UPI risk policy), but paying to a UPI ID is normal.
            <>
              <button type="button" className="btn dn-pay" onClick={copy}>{copied ? (hi ? "✓ UPI ID कॉपी हो गया" : "✓ UPI ID copied") : (hi ? "UPI ID कॉपी करें" : "Copy UPI ID")}</button>
              <p className="dn-how">{hi ? <>फिर किसी भी UPI ऐप में <b>UPI ID पर भेजें</b> चुनें और <b>₹{value}</b> भेजें।</> : <>Then open any UPI app, choose <b>Pay to UPI ID</b> and send <b>₹{value}</b>.</>}</p>
            </>
          )}
        </div>
        <div className="dn-qr dn-oncomputer">{qr ? <img src={qr} width={180} height={180} alt={hi ? "UPI QR कोड" : "UPI QR code"} /> : <span className="dn-qr-sk" />}<p>{hi ? <>फ़ोन के किसी भी UPI ऐप से स्कैन करें — <b>₹{value}</b></> : <>Scan with any UPI app — <b>₹{value}</b></>}</p></div>
        <p className="dn-id">{upi} <button type="button" onClick={copy}>{copied ? (hi ? "कॉपी हुआ" : "Copied") : (hi ? "कॉपी" : "Copy")}</button>
          <span>{hi ? "UPI ऐप में Rewind चलाने वाले का नाम दिखेगा।" : "Your UPI app shows the name of the person who runs Rewind."}</span></p>
      </section>}
      {paypal && <section className="dn-card dn-alt">
        <h2>{hi ? "भारत के बाहर से? PayPal" : "Outside India? PayPal"}</h2>
        <div className="dn-amts" role="group" aria-label="Amount">{USD.map((a) => <button key={a} type="button" aria-pressed={usd === a} onClick={() => setUsd(a)}>${a}</button>)}</div>
        <a className="btn dn-pp" href={`https://www.paypal.com/paypalme/${encodeURIComponent(paypal)}/${usd}USD`} target="_blank" rel="noopener noreferrer">{hi ? `PayPal से $${usd} दें` : `Give $${usd} with PayPal`}</a>
      </section>}
    </div>
  );
}
