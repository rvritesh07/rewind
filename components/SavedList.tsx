"use client";
import { db } from "@/lib/db/client";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { DICT, type Lang } from "@/lib/i18n";
import type { Paper } from "@/lib/types";
import { useSaved } from "./ClientBits";
import PaperCard from "./PaperCard";
import { currentUser } from "@/lib/savedSync";

export default function SavedList({ lang }: { lang: Lang }) {
  const t = DICT[lang]; const { ids, ready } = useSaved();
  const [rows, setRows] = useState<Paper[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { const f = () => setSignedIn(Boolean(currentUser())); f(); window.addEventListener("rw-auth", f); return () => window.removeEventListener("rw-auth", f); }, []);
  useEffect(() => {
    // nothing is decided before this phone's list has been read (it used to flash "Nothing saved yet" first)
    if (!ready) return;
    if (!ids.length) { setRows([]); return; }
    // the copy kept from last time shows at once; the fresh list replaces it when it arrives (and offline it stays)
    const kept = () => { try { return (JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]).filter((p) => ids.includes(p.id)); } catch { return []; } };
    const k = kept(); if (k.length) setRows((r) => r ?? k);
    db.rpc("papers_by_ids", { p_ids: ids }).then(({ data, error }) => {
      if (error || !data || !(data as Paper[]).length) { setRows(kept()); return; } // saved ids but no papers back: the server failed
      setRows(data as Paper[]); try { localStorage.setItem("rw.saved.rows", JSON.stringify(data)); } catch {}
    }, () => setRows(kept()));
  }, [ids, ready]);
  return (
    <main className="wrap lists">
      <div className="ptop"><h1>{t.savedTitle}</h1><p className="sub">{rows?.length ? t.count(rows.length) : (lang === "hi" ? "रिवीज़न के लिए पेपर यहाँ रखें" : "Keep papers here for revision")}</p>{!signedIn && <Link href="/account?mode=signin&next=/saved" className="sync-link">{t.syncLink}</Link>}</div>
      <div style={{ marginTop: 20 }}>
        {rows === null ? <div className="plist" aria-busy="true">{ids.slice(0, 6).map((id) => <div key={id} className="sv-sk" />)}</div> : rows.length === 0 ? <div className="empty sv-empty">
            <h2>{t.savedEmpty}</h2><p>{t.savedEmptySub}</p>
            <Link href="/papers" className="btn btn-primary sv-cta">{lang === "hi" ? "पेपर ढूँढें" : "Find papers"} →</Link>
          </div> : (
          <div className="plist">{rows.map((p, i) => <PaperCard key={p.id} p={p} i={i} lang={lang} save />)}</div>
        )}
      </div>
    </main>
  );
}
