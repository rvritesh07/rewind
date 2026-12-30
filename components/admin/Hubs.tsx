"use client";
// Admin screens that bring several older sections under one roof:
// - Inbox: papers to check, combined PDFs to split, students' requests, their feedback and crashes, failed items, and history
// - Add papers: one drop area; Rewind picks the upload mode from what was dropped (and you can change it)
// - Catalog: boards & courses, categories, year notes, import
import { useEffect, useState } from "react";
import { db } from "@/lib/db/client";
import { capCount, capLabel } from "./shared";
import { client } from "@/lib/authClient";
import { Inbox } from "./Crawler";
import ToSplit from "./ToSplit";
import Requests from "./Requests";
import AiDone from "./AiDone";
import Feedback from "./Feedback";
import Duplicates from "./Duplicates";
import SmartUpload from "../SmartUpload";
import CombinedUpload from "./CombinedUpload";
import Catalog from "./Catalog";
import { Categories, Importer, Notes, Uploader } from "./Sections";

const Seg = <K extends string>({ list, value, set, label }: { list: readonly (readonly [K, string, number?])[]; value: K; set: (k: K) => void; label: string }) => (
  <div className="seg2" role="tablist" aria-label={label}>
    {list.map(([k, l, n]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => set(k)}>{l}{n !== undefined && <em>{capLabel(n)}</em>}</button>)}
  </div>
);
// the view inside a hub lives in the address (?view=…), so refresh and links keep it
const useView = <K extends string>(keys: readonly K[], first: K): [K, (k: K) => void] => {
  const [v, setV] = useState<K>(first);
  useEffect(() => { const q = new URLSearchParams(location.search).get("view") as K | null; if (q && keys.includes(q)) setV(q); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: K) => { setV(k); const u = new URL(location.href); u.searchParams.set("view", k); history.replaceState(null, "", u); };
  return [v, set];
};

const INBOX = ["check", "ai", "split", "dupes", "requests", "feedback", "failed", "history"] as const;
type InboxView = (typeof INBOX)[number];
export function InboxHub({ role }: { role: string }) {
  const [view, setView] = useView<InboxView>(INBOX, "check");
  const [n, setN] = useState<Record<string, number>>({});
  useEffect(() => {
    const count = async () => {
      const sb = client; const tok = (await sb.auth.getSession())?.data.session?.access_token || "";
      const [a, b, c, d, e] = await Promise.all([
        capCount(db.from("crawl_items").select("id").eq("status", "review")),
        capCount(db.from("crawl_items").select("id").eq("status", "split")),
        capCount(db.from("crawl_items").select("id").eq("status", "error")),
        ...["requests", "feedback"].map((x) => fetch(`/api/${x}?open=1`, { headers: { authorization: `Bearer ${tok}` }, cache: "no-store" }).then((r) => r.json()).catch(() => ({})) as Promise<{ count?: number }>),
      ]);
      setN({ check: a, split: b, failed: c, requests: d.count || 0, feedback: e.count || 0 });
    };
    count(); addEventListener("rw:inbox", count); return () => removeEventListener("rw:inbox", count);
  }, []);
  const full = role === "owner" || role === "admin";
  const list = ([["check", "Papers to check", n.check], ["ai", "Done by AI"], ["split", "Combined PDFs", n.split], ["dupes", "Duplicates"], ["requests", "Requests", n.requests], ["feedback", "Feedback", n.feedback], ["failed", "Failed", n.failed], ["history", "History"]] as const)
    .filter(([k]) => full || (k !== "split" && k !== "feedback" && k !== "dupes"));
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Seg list={list} value={view} set={setView} label="Inbox" />
      {view === "check" ? <Inbox key="check" statuses={["review"]} /> : view === "ai" ? <AiDone /> : view === "split" ? <ToSplit /> : view === "dupes" ? <Duplicates /> : view === "requests" ? <Requests /> : view === "feedback" ? <Feedback />
        : view === "failed" ? <Inbox key="failed" statuses={["error"]} /> : <Inbox key="history" statuses={["published", "rejected", "skipped"]} />}
    </div>
  );
}

type Mode = "smart" | "bulk" | "combined";
const MODES: readonly (readonly [Mode, string, string])[] = [
  ["smart", "Photos or a scan of one paper", "Read with AI and filed. You check it in the Inbox."],
  ["bulk", "Official PDFs, one paper each", "Pick the board once. They go live as they are."],
  ["combined", "One PDF with many papers", "Cut into single papers and filed one by one."],
];
// a quick guess from the files themselves: pictures or a ZIP → AI; one long PDF → combined; otherwise official PDFs
async function guess(files: File[]): Promise<Mode> {
  if (files.some((f) => f.type.startsWith("image/"))) return "smart";
  if (files.some((f) => /\.zip$/i.test(f.name) || /zip/.test(f.type))) return "smart"; // a ZIP is usually mixed (courses, semesters, years): the AI sorts each paper
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
  if (files.length === 1 && pdfs.length === 1) {
    try {
      const head = new Uint8Array(await pdfs[0].arrayBuffer());
      const pages = (new TextDecoder("latin1").decode(head).match(/\/Type\s*\/Page[^s]/g) || []).length; // rough count: page objects in the file
      if (pages >= 12) return "combined";
    } catch { /* fall through */ }
  }
  return "bulk";
}
export function AddPapers() {
  const [files, setFiles] = useState<File[] | null>(null); const [mode, setMode] = useState<Mode | null>(null); const [over, setOver] = useState(false); const [k, setK] = useState(0);
  const take = async (l: FileList | null) => { const f = l ? [...l] : []; if (!f.length) return; setMode(await guess(f)); setFiles(f); setK((x) => x + 1); };
  const reset = () => { setFiles(null); setMode(null); };
  if (!files || !mode) return (
    <div style={{ display: "grid", gap: 16 }}>
      <label className={`add-drop${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}>
        <input type="file" multiple accept="application/pdf,.pdf,image/*,.zip,application/zip" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
        <b>Drop photos, PDFs or a ZIP here</b><span className="hint">or choose files</span>
      </label>
      <p className="hint" style={{ margin: 0 }}>What happens next</p>
      <div className="add-how">{MODES.map(([m, t, d]) => <div key={m}><b>{t}</b><span className="hint">{d}</span></div>)}</div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="add-picked">
        <span><b>{files.length} file{files.length === 1 ? "" : "s"}</b> · {files.slice(0, 3).map((f) => f.name).join(", ")}{files.length > 3 ? "…" : ""}</span>
        <button className="btn btn-sm btn-ghost" onClick={reset}>Choose other files</button>
      </div>
      <div className="seg2" role="radiogroup" aria-label="What's in these files">
        {MODES.map(([m, t]) => <button key={m} role="radio" aria-checked={mode === m} aria-selected={mode === m} onClick={() => { setMode(m); setK((x) => x + 1); }}>{t}</button>)}
      </div>
      <div key={`${mode}-${k}`}>{mode === "smart" ? <div className="panel"><SmartUpload admin initial={files} /></div> : mode === "combined" ? <CombinedUpload initial={files} /> : <Uploader initial={files} />}</div>
    </div>
  );
}

const CAT = ["boards", "categories", "notes", "import"] as const;
type CatView = (typeof CAT)[number];
export function CatalogHub() {
  const [view, setView] = useView<CatView>(CAT, "boards");
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Seg list={[["boards", "Boards & courses"], ["categories", "Categories"], ["notes", "Year notes"], ["import", "Import"]] as const} value={view} set={setView} label="Catalog" />
      {view === "boards" ? <Catalog /> : view === "categories" ? <Categories /> : view === "notes" ? <Notes /> : <Importer />}
    </div>
  );
}
