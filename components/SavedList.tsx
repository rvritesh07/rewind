"use client";
import { db } from "@/lib/db/client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { DICT, type Lang } from "@/lib/i18n";
import type { Paper } from "@/lib/types";
import { useSaved } from "./ClientBits";
import PaperCard from "./PaperCard";
import { currentUser } from "@/lib/savedSync";

export default function SavedList({ lang }: { lang: Lang }) {
  const t = DICT[lang]; const { ids } = useSaved();
  const [rows, setRows] = useState<Paper[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { const f = () => setSignedIn(Boolean(currentUser())); f(); window.addEventListener("rw-auth", f); return () => window.removeEventListener("rw-auth", f); }, []);
  useEffect(() => {
    const sb = supabase(); if (!sb) return;
    if (!ids.length) { setRows([]); return; }
    // keep a copy so the list still shows when the phone is offline
    db.rpc("papers_by_ids", { p_ids: ids }).then(({ data, error }) => {
      if (error || !data) { try { const c = JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]; setRows(c.filter((p) => ids.includes(p.id))); } catch { setRows([]); } return; }
      setRows(data as Paper[]); try { localStorage.setItem("rw.saved.rows", JSON.stringify(data)); } catch {}
    }, () => { try { setRows((JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]).filter((p) => ids.includes(p.id))); } catch { setRows([]); } });
  }, [ids]);
  return (
    <main className="wrap lists">
      <div className="ptop"><h1>{t.savedTitle}</h1><p className="sub">{rows?.length ? t.count(rows.length) : (lang === "hi" ? "रिवीज़न के लिए पेपर यहाँ रखें" : "Keep papers here for revision")}</p>{!signedIn && <Link href="/account?mode=signin&next=/saved" className="sync-link">{t.syncLink}</Link>}</div>
      <div style={{ marginTop: 20 }}>
        {rows === null ? <p className="hint">…</p> : rows.length === 0 ? <div className="empty sv-empty">
            <h2>{t.savedEmpty}</h2><p>{t.savedEmptySub}</p>
            <Link href="/papers" className="btn btn-primary sv-cta">{lang === "hi" ? "पेपर ढूँढें" : "Find papers"} →</Link>
          </div> : (
          <div className="plist">{rows.map((p, i) => <PaperCard key={p.id} p={p} i={i} lang={lang} save />)}</div>
        )}
      </div>
    </main>
  );
}
