"use client";
// Pick an amount → pay with any UPI app (one tap on phones, QR on laptops) or PayPal from abroad.
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

const AMOUNTS = [29, 49, 99, 199, 499];
const USD = [3, 5, 10, 25];

export default function Donate({ lang, upi, upiName, paypal, merchant = false }: { lang: Lang; upi: string; upiName: string; paypal: string; merchant?: boolean }) {
  const hi = lang === "hi";
  const [amt, setAmt] = useState(49); const [custom, setCustom] = useState(""); const [usd, setUsd] = useState(5);
  const [phone, setPhone] = useState(false); const [qr, setQr] = useState(""); const [copied, setCopied] = useState(false);
  const value = custom ? Math.max(1, Math.min(100000, Math.round(Number(custom) || 0))) : amt;
  const link = upi ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(upiName)}&am=${value}&cu=INR&tn=${encodeURIComponent("Support Rewind")}` : "";
  useEffect(() => { setPhone(/android|iphone|ipad|ipod/i.test(navigator.userAgent)); }, []);
  useEffect(() => {
    if (!link) return; let live = true;
    import("qrcode").then((Q) => Q.toDataURL(link, { margin: 1, width: 240, color: { dark: "#0E2240", light: "#ffffff" } })).then((d) => { if (live) setQr(d); }).catch(() => {});
    return () => { live = false; };
  }, [link]);
  const copy = async () => { try { await navigator.clipboard.writeText(upi); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };

  return (
    <div className="dn">
      {upi && <section className="dn-card">
        <div className="dn-h"><span className="dn-flag">🇮🇳</span><div><h2>{hi ? "UPI से (भारत)" : "With UPI (India)"}</h2><p>{hi ? "GPay, PhonePe, Paytm या कोई भी UPI ऐप" : "GPay, PhonePe, Paytm or any UPI app"}</p></div></div>
        <div className="dn-amts" role="group" aria-label={hi ? "राशि" : "Amount"}>
          {AMOUNTS.map((a) => <button key={a} type="button" aria-pressed={!custom && amt === a} onClick={() => { setAmt(a); setCustom(""); }}>₹{a}</button>)}
          <label className="dn-custom"><span>₹</span><input inputMode="numeric" placeholder={hi ? "अपनी राशि" : "Other"} value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
        </div>
        {phone && merchant ? (
          <a className="btn dn-pay" href={link}>{hi ? `₹${value} दान करें` : `Give ₹${value}`}</a>
        ) : phone ? (
          // Personal UPI IDs: GPay/PhonePe flag one-tap links from websites (UPI risk policy), but paying by UPI ID or QR is normal.
          <div className="dn-steps">
            <button type="button" className="btn dn-pay" onClick={copy}>{copied ? (hi ? "✓ UPI ID कॉपी हो गया" : "✓ UPI ID copied") : (hi ? "1. UPI ID कॉपी करें" : "1. Copy the UPI ID")}</button>
            <p>{hi ? <>2. GPay / PhonePe / Paytm खोलें → <b>UPI ID पर भेजें</b> → पेस्ट करें → <b>₹{value}</b></> : <>2. Open GPay / PhonePe / Paytm → <b>Pay to UPI ID</b> → paste → <b>₹{value}</b></>}</p>
            <div className="dn-qr sm">{qr ? <img src={qr} width={150} height={150} alt={hi ? "UPI QR कोड" : "UPI QR code"} /> : <span className="dn-qr-sk" />}
              <p>{hi ? "या QR सेव करें और UPI ऐप के स्कैनर में गैलरी से चुनें।" : "Or save this QR and pick it from the gallery in your UPI app's scanner."}{qr && <> <a href={qr} download="rewind-upi-qr.png">{hi ? "QR सेव करें" : "Save QR"}</a></>}</p></div>
          </div>
        ) : (
          <div className="dn-qr">{qr ? <img src={qr} width={200} height={200} alt={hi ? "UPI QR कोड" : "UPI QR code"} /> : <span className="dn-qr-sk" />}<p>{hi ? `फ़ोन के किसी भी UPI ऐप से स्कैन करें — ₹${value}` : `Scan with any UPI app on your phone — ₹${value}`}</p></div>
        )}
        <p className="dn-who">{hi ? "आपका UPI ऐप बैंक अकाउंट होल्डर (Rewind चलाने वाले) का नाम दिखाएगा — यह सही है।" : "Your UPI app will show the bank account holder's name — that's the person who runs Rewind."}</p>
        <p className="dn-id">UPI ID: <b>{upi}</b> <button type="button" onClick={copy}>{copied ? (hi ? "कॉपी हो गया" : "Copied") : (hi ? "कॉपी करें" : "Copy")}</button></p>
      </section>}
      {paypal && <section className="dn-card">
        <div className="dn-h"><span className="dn-flag" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></svg></span><div><h2>{hi ? "PayPal से (विदेश से)" : "With PayPal (from abroad)"}</h2><p>{hi ? "कार्ड या PayPal बैलेंस" : "Card or PayPal balance"}</p></div></div>
        <div className="dn-amts" role="group" aria-label="Amount">{USD.map((a) => <button key={a} type="button" aria-pressed={usd === a} onClick={() => setUsd(a)}>${a}</button>)}</div>
        <a className="btn dn-pp" href={`https://www.paypal.com/paypalme/${encodeURIComponent(paypal)}/${usd}USD`} target="_blank" rel="noopener noreferrer">{hi ? `PayPal से $${usd} दें` : `Give $${usd} with PayPal`}</a>
      </section>}
    </div>
  );
}
