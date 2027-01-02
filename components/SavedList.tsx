"use client";
import { db } from "@/lib/db/client";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { DICT, type Lang } from "@/lib/i18n";
import type { Paper } from "@/lib/types";
import { useSaved } from "./ClientBits";
import PaperCard from "./PaperCard";
import { currentUser } from "@/lib/savedSync";
import Doodle from "@/components/Doodle";

export default function SavedList({ lang, signedIn: hint = false }: { lang: Lang; signedIn?: boolean }) {
  const t = DICT[lang]; const { ids, ready } = useSaved();
  const [rows, setRows] = useState<Paper[] | null>(null); const [failed, setFailed] = useState(false); const [tick, setTick] = useState(0);
  // starts from the server's hint (the rw_me cookie): the "Sign in to sync" button used to show and then vanish for a
  // signed-in student while their session loaded, and the header jumped
  const [signedIn, setSignedIn] = useState(hint);
  useEffect(() => { const f = () => setSignedIn(Boolean(currentUser())); if (currentUser()) f(); window.addEventListener("rw-auth", f); return () => window.removeEventListener("rw-auth", f); }, []);
  const key = ids.join(","); // the list re-renders on every sync event; refetch only when the saved papers really changed
  useEffect(() => {
    // nothing is decided before this phone's list has been read (it used to flash "Nothing saved yet" first)
    if (!ready) return;
    if (!ids.length) { setRows([]); return; }
    // the copy kept from last time shows at once; the fresh list replaces it when it arrives (and offline it stays)
    const inOrder = (ps: Paper[]) => ps.filter((p) => ids.includes(p.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); // the kept copy and the fresh one in the same order, so cards don't swap places
    const kept = () => { try { return inOrder(JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]); } catch { return []; } };
    const k = kept(); if (k.length) setRows((r) => r ?? k);
    // the server failed and this phone kept no copy: say so, rather than "Nothing saved yet" over papers they did save
    const fail = () => { const c = kept(); setRows(c); setFailed(!c.length); };
    setFailed(false);
    db.rpc("papers_by_ids", { p_ids: ids }).then(({ data, error }) => {
      if (error || !data) { fail(); return; }
      if (!(data as Paper[]).length) { setRows(kept()); return; } // none of them exist any more
      setRows(inOrder(data as Paper[])); try { localStorage.setItem("rw.saved.rows", JSON.stringify(data)); } catch {}
    }, fail);
  }, [key, ready, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="wrap rw-page">
      <header className="rw-ph sv-ph">
        <div><h1>{t.savedTitle}</h1><p>{rows?.length ? `${t.count(rows.length)} ${lang === "hi" ? "सेव" : "saved"}` : lang === "hi" ? "जो पेपर आप सेव करते हैं, वे यहाँ रहते हैं।" : "Papers you save stay here."}</p></div>
        {!signedIn && <Link href="/account?mode=signin&next=/saved" className="rw-btn line">{t.syncLink}</Link>}
      </header>
      {rows === null ? <div className="pgrid" aria-busy="true">{(ids.length ? ids.slice(0, 4) : ["a", "b", "c", "d"]).map((id) => <div key={id} className="sv-sk"><span className="sv-sk-pic" /><span className="sv-sk-b"><i /><i /></span></div>)}</div>
        : failed ? <div className="rw-card rw-blank" role="alert"><Doodle d="signal" size={140} /><b>{lang === "hi" ? "आपके सेव पेपर लोड नहीं हुए" : "Your saved papers didn't load"}</b>
            <span>{lang === "hi" ? "वे सुरक्षित हैं। इंटरनेट देखकर फिर कोशिश करें।" : "They're still saved. Check your connection and try again."}</span>
            <button type="button" className="rw-btn ink" onClick={() => { setRows(null); setTick((n) => n + 1); }}>{lang === "hi" ? "फिर कोशिश करें" : "Try again"}</button></div>
        : rows.length === 0 ? <div className="rw-card rw-blank"><Doodle d="bag" size={150} /><b>{t.savedEmpty}</b><span>{t.savedEmptySub}</span>
            <Link href="/papers" className="rw-btn ink">{lang === "hi" ? "पेपर ढूँढें" : "Find papers"}</Link></div>
        : <div className="pgrid">{rows.map((p, i) => <PaperCard key={p.id} p={p} i={i} lang={lang} />)}</div>}
    </main>
  );
}
