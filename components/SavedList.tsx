"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { DICT, type Lang } from "@/lib/i18n";
import { fmtSize, loc, bodyProgram, bodyLabel } from "@/lib/util";
import type { Paper } from "@/lib/types";
import { SaveButton, useSaved } from "./ClientBits";
import { IDl } from "./Icons";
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
    sb.rpc("papers_by_ids", { p_ids: ids }).then(({ data, error }) => {
      if (error || !data) { try { const c = JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]; setRows(c.filter((p) => ids.includes(p.id))); } catch { setRows([]); } return; }
      setRows(data as Paper[]); try { localStorage.setItem("rw.saved.rows", JSON.stringify(data)); } catch {}
    }, () => { try { setRows((JSON.parse(localStorage.getItem("rw.saved.rows") || "[]") as Paper[]).filter((p) => ids.includes(p.id))); } catch { setRows([]); } });
  }, [ids]);
  return (
    <main className="wrap">
      <div className="ptop"><h1>{t.savedTitle}</h1><p className="sub">{t.count(rows?.length || 0)}{!signedIn && <> · <Link href="/account?mode=signin" className="sync-link">{t.syncLink}</Link></>}</p></div>
      <div style={{ marginTop: 20 }}>
        {rows === null ? <p className="hint">…</p> : rows.length === 0 ? <div className="empty sv-empty">
            <div className="sv-art" aria-hidden="true">
              <div className="sv-card c1"><b /><i /><i /><i /></div>
              <div className="sv-card c2"><b /><i /><i /><i /><span className="sv-mark" /></div>
              <div className="sv-card c3"><b /><i /><i /><i /></div>
              <span className="sv-tap" />
              <div className="sv-tray"><span className="sv-cnt">+1</span></div>
            </div>
            <h3>{t.savedEmpty}</h3><p>{t.savedEmptySub}</p>
            <Link href="/papers" className="btn btn-primary sv-cta">{lang === "hi" ? "पेपर ढूँढें" : "Find papers"} →</Link>
          </div> : (
          <div className="grid">{rows.map((p) => (
            <article className="pc2" key={p.id}>
              <div className="cover"><div className="ex">{bodyProgram(bodyLabel(lang, p), loc(lang, p.program, p.program_hi))}</div>
                <Link href={`/paper/${p.id}`} className="ttl">{loc(lang, p.subject, p.subject_hi)}</Link>
                <div className="rw"><span>{p.variant}</span><span className="yr">{p.year}</span></div></div>
              <div className="body"><div className="tags">{p.file_size ? <span className="tag">{fmtSize(p.file_size)}</span> : null}</div>
                <div className="acts"><a className="btn dl" href={`/api/download/${p.id}`} rel="nofollow"><IDl />{t.download}</a><SaveButton id={p.id} lang={lang} /></div></div>
            </article>))}</div>
        )}
      </div>
    </main>
  );
}
