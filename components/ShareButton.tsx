"use client";
// One "Share" button for the whole site. Phones (and laptops that support it) get their own share sheet, so people can
// pick any app — WhatsApp, Instagram, Telegram, Gmail, Nearby Share… Elsewhere a small Rewind sheet offers the
// common apps and "Copy link".
import { toast } from "./StatusBox";
import { sfx } from "@/lib/sound";
import { useEffect, useRef, useState } from "react";
import { useSheetDrag } from "./sheetDrag";
import { createPortal } from "react-dom";
import type { ShareData } from "@/lib/share";

const ICONS: Record<string, React.JSX.Element> = {
  wa: <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.6 12.6c-.2.6-1.1 1.1-1.6 1.2-.4 0-.9.1-2.9-.7-2.4-1-3.9-3.4-4-3.6-.1-.2-1-1.3-1-2.5s.6-1.8.9-2c.2-.3.5-.3.6-.3h.5c.2 0 .4 0 .6.4l.8 2c.1.2.1.3 0 .5l-.3.4-.4.4c-.1.1-.3.3-.1.5.1.3.7 1.1 1.5 1.8 1 .9 1.8 1.1 2 1.2.3.1.4.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.9.9c.3.1.4.2.5.3 0 .1 0 .6-.2 1.1z" fill="currentColor" stroke="none" />,
  tg: <path d="m21 4-3 16-5.5-4.5L10 18l-.5-4.5L18 7l-10 5.5L3 11z" />,
  fb: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" />,
  xc: <path transform="translate(4.5 4.5) scale(.625)" fill="currentColor" stroke="none" d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.6l5.24 6.93zm-1.29 19.5h2.04L6.49 3.24H4.3z" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  sms: <path d="M4 5h16v11H8l-4 4z" />,
  link: <><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};
const Ic = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[k]}</svg>;

export default function ShareButton({ data, className, label, hi = false, children }: { data: ShareData; className?: string; label?: string; hi?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false); const [copied, setCopied] = useState(false);
  const sheet = useRef<HTMLDivElement>(null); const { close: glide } = useSheetDrag(sheet, sheet, () => setOpen(false), open); // phones: pull down to close
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [open]);
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: data.title, text: data.text, url: data.url }); return; }
      catch (e) { if ((e as Error).name === "AbortError") return; /* not allowed here: fall back to our sheet */ }
    }
    setCopied(false); setOpen(true);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(data.url); }
    catch { const i = document.createElement("input"); i.value = data.url; document.body.appendChild(i); i.select(); document.execCommand("copy"); i.remove(); }
    setCopied(true); sfx("ok"); setTimeout(() => setOpen(false), 600); toast({ text: hi ? "लिंक कॉपी हुआ" : "Link copied", kind: "ok" });
  };
  const t = encodeURIComponent(data.text), u = encodeURIComponent(data.url);
  const apps: [string, string, string][] = [
    ["wa", "WhatsApp", `https://wa.me/?text=${encodeURIComponent(data.wa)}`],
    ["tg", "Telegram", `https://t.me/share/url?url=${u}&text=${t}`],
    ["fb", "Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ["xc", "X", `https://x.com/intent/post?text=${t}&url=${u}`],
    ["mail", hi ? "ईमेल" : "Email", `mailto:?subject=${encodeURIComponent(data.title)}&body=${encodeURIComponent(`${data.text}\n\n${data.url}`)}`],
    ["sms", hi ? "मैसेज" : "Message", `sms:?&body=${encodeURIComponent(`${data.text} ${data.url}`)}`],
  ];
  return (
    <>
      <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={share}>{children}</button>
      {open && createPortal(
        <div className="shs-wrap" onClick={glide}>
          <div ref={sheet} className="shs" role="dialog" aria-modal="true" aria-label={hi ? "शेयर करें" : "Share"} onClick={(e) => e.stopPropagation()}>
            <div className="shs-top"><b>{hi ? "शेयर करें" : "Share"}</b><button type="button" className="shs-x" aria-label={hi ? "बंद करें" : "Close"} onClick={glide} autoFocus><Ic k="close" /></button></div>
            <div className="shs-apps">
              {apps.map(([k, n, href]) => <a key={k} className={`shs-app shs-${k}`} href={href} target={k === "mail" || k === "sms" ? undefined : "_blank"} rel="noopener" onClick={() => setTimeout(() => setOpen(false), 200)}><span><Ic k={k} /></span>{n}</a>)}
            </div>
            <div className="shs-copy"><span>{data.url.replace(/^https?:\/\//, "")}</span><button type="button" onClick={copy}><Ic k="link" />{copied ? (hi ? "कॉपी हुआ ✓" : "Copied ✓") : (hi ? "लिंक कॉपी करें" : "Copy link")}</button></div>
          </div>
        </div>, document.body)}
    </>
  );
}
