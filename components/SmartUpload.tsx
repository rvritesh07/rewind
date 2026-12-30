"use client";
import { fetchAll } from "./admin/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { say as toast } from "./StatusBox"; // a local `say` below reports page-prep progress
import { ensureHuman } from "./Turnstile";
import Link from "@/components/Link";
import type { AuthSession as Session } from "@/lib/authClient";
import { client } from "@/lib/authClient";
import { uploadPaperFile } from "@/lib/clientFiles";
import { ocrPages, pagesToJpeg, pdfPages, pdfText, photosToPages } from "@/lib/readPaper";
import type { Line } from "@/lib/rebuild/extract";
import { askAndSubscribe, shouldAsk } from "@/lib/push";
import { sfx } from "@/lib/sound";
import "./upload.css";
import PlaceForm, { type Ask, type Placed } from "./PlaceForm";
import dynamic from "next/dynamic";
const Scanner = dynamic(() => import("./scan/Scanner"), { ssr: false });

type Step = "prepare" | "upload" | "ai" | "file";
type State = "wait" | "busy" | "published" | "duplicate" | "review" | "error" | "cancelled";
type Job = {
  key: string; name: string; kind: "pdf" | "images"; files: File[]; load?: () => Promise<File>; scanned?: boolean; bodyId?: string; bodyName?: string; year?: number; course?: string; subject?: string; // where it's from: the upload form (bodyName: typed when not listed) // scanned: pages from the camera scanner, already straightened
  state: State; msg: string; where?: string; paperId?: string | null;
  pct: number; step: Step; detail?: string; sent?: string; secs?: number;
  received?: boolean; // the server has the paper: it finishes it even if the student leaves
  ask?: Ask; // read well but where it belongs is unclear: the student picks it (PlaceForm)
};
type Ev = { t: string; stage?: string; chars?: number; q?: number; http?: number; [k: string]: unknown };

const MAX = 40 * 1024 * 1024;
const STEPS: Array<[Step, string]> = [["prepare", "Preparing"], ["upload", "Uploading"], ["ai", "Reading"], ["file", "Filing"]];
const isImg = (n: string, t = "") => /^image\//.test(t) || /\.(jpe?g|png|webp)$/i.test(n);
const isPdf = (n: string, t = "") => t === "application/pdf" || /\.pdf$/i.test(n);
const isZip = (f: File) => /zip/.test(f.type) || /\.zip$/i.test(f.name);
const mb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const uid = () => Math.random().toString(36).slice(2);
const base = (n: string) => n.split("/").pop() || n;

// Sends one request with real upload progress (bytes sent) and reads the server's live events (one JSON per line).
async function post(token: string, body: string, on: { up: (sent: number, total: number) => void; sent: () => void; ev: (e: Ev) => void; xhr: (x: XMLHttpRequest) => void }): Promise<{ http: number; d: Record<string, unknown> }> {
  await ensureHuman();
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); let seen = 0, final: Ev | null = null; on.xhr(x);
    const pump = () => {
      const txt = x.responseText; let i: number;
      while ((i = txt.indexOf("\n", seen)) >= 0) { const line = txt.slice(seen, i).trim(); seen = i + 1; if (!line) continue; try { const e = JSON.parse(line) as Ev; if (e.t === "done") final = e; else on.ev(e); } catch { /* ignore */ } }
    };
    x.open("POST", "/api/upload"); x.setRequestHeader("content-type", "application/json"); x.setRequestHeader("authorization", `Bearer ${token}`);
    x.upload.onprogress = (e) => on.up(e.loaded, e.lengthComputable ? e.total : body.length);
    x.upload.onload = () => on.sent();
    x.onprogress = pump;
    x.onload = () => {
      if (!/ndjson/.test(x.getResponseHeader("content-type") || "")) { let d: Record<string, unknown>; try { d = JSON.parse(x.responseText); } catch { d = { error: `Server error ${x.status}` }; } return resolve({ http: x.status, d }); }
      pump(); const f = final as Ev | null;
      if (!f) return resolve({ http: 500, d: { error: "The connection closed early. Please try again." } });
      const { t: _t, http, ...d } = f; resolve({ http: Number(http) || 200, d });
    };
    x.onerror = () => reject(new Error("Network error — check your connection and try again."));
    x.onabort = () => reject(new Error("Cancelled"));
    x.ontimeout = () => reject(new Error("The server took too long. Please try again."));
    x.timeout = 310_000;
    x.send(body);
  });
}

// Drop papers in — we read them, retype them, work out board / course / subject / year and file them.
// Admins can drop many PDFs or a ZIP of them; those run five at a time.
/** signedIn: the server's hint (rw_me cookie), so the first paint already has the right shape — no jump when the session is read. */
export default function SmartUpload({ admin = false, signedIn, initial }: { admin?: boolean; signedIn?: boolean; initial?: File[] }) {
  const sb = client;
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [jobs, setJobs] = useState<Job[]>([]); const [over, setOver] = useState(false); const [keep, setKeep] = useState(true); const [unzipping, setUnzipping] = useState("");
  const running = useRef(new Set<string>()); const stopped = useRef(new Set<string>()); const xhrs = useRef(new Map<string, XMLHttpRequest>()); const keepRef = useRef(keep); keepRef.current = keep;
  const LIMIT = admin ? 5 : 1; // admin batches: five papers at a time (the heavy container has four copies)
  const [ask, setAsk] = useState<"no" | "show" | "on">("no"); // the one-time "turn on notifications" card
  const [scanning, setScanning] = useState(false);
  // admin: where a batch of papers is from, for the ones that don't print their university / board (most college papers)
  type B = { id: string; name: string; short_name: string | null; category_id: string };
  const [cats, setCats] = useState<{ id: string; name: string }[]>([]); const [bodyList, setBodyList] = useState<B[]>([]); const [listErr, setListErr] = useState(false); const [listTry, setListTry] = useState(0);
  const [cat, setCat] = useState(""); const [q, setQ] = useState(""); const [fromId, setFromId] = useState("");
  const fromRef = useRef(""); fromRef.current = fromId;
  const fromName = bodyList.find((b) => b.id === fromId)?.name || "";
  // the student's form: where the paper is from and its year are required, course and subject optional
  const OTHER = "other"; const [other, setOther] = useState(""); const [yr, setYr] = useState(""); const [course, setCourse] = useState(""); const [subj, setSubj] = useState("");
  const ready = admin || ((!!fromId && fromId !== OTHER) || other.trim().length >= 3) && !!yr;
  const years = useMemo(() => Array.from({ length: new Date().getFullYear() - 1989 }, (_, i) => new Date().getFullYear() - i), []);
  const inCat = useMemo(() => {
    const t = q.trim().toLowerCase();
    const hit = (b: B) => b.name.toLowerCase().includes(t) || (b.short_name || "").toLowerCase().includes(t);
    if (!t) return bodyList.filter((b) => b.category_id === cat);
    // searching looks everywhere, the chosen type first: the type above is a guess, and a student whose university
    // is filed under another one was searching an empty list with no way to know why
    const all = bodyList.filter(hit);
    return [...all.filter((b) => b.category_id === cat), ...all.filter((b) => b.category_id !== cat)];
  }, [bodyList, cat, q]);
  // the student's "University, board or exam" list: one box that opens with its own search on top (a native select can't)
  const [pickOpen, setPickOpen] = useState(false); const pickRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pickOpen) return;
    const off = (e: PointerEvent) => { if (!pickRef.current?.contains(e.target as Node)) setPickOpen(false); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [pickOpen]);
  const bodyText = (b: B) => (b.short_name ? `${b.name} (${b.short_name})` : b.name);
  const pickBody = (id: string) => {
    const b = bodyList.find((x) => x.id === id);
    if (b && b.category_id !== cat) setCat(b.category_id); // chosen from another type: bring Type along
    setFromId(id); setPickOpen(false); setQ("");
  };
  // admin: dropped papers wait here until Start, so "From" can be set first (it used to start at once, before it was picked)
  const [go, setGo] = useState(false);
  const start = () => {
    const id = fromRef.current, picked = id && id !== OTHER ? id : undefined;
    const form = admin ? {} : { bodyName: picked ? undefined : other.trim(), year: Number(yr), course: course.trim() || undefined, subject: subj.trim() || undefined };
    setJobs((j) => j.map((x) => (x.state === "wait" ? { ...x, bodyId: picked, ...form } : x))); setGo(true);
  };
  useEffect(() => { // the site's own lists: boards, entrance exams, universities, govt jobs… and what's in each
    if (!admin) { // students: the public list (cached), grouped by its four kinds
      const NAMES: Record<string, string> = { universities: "University or college", "school-boards": "School board", entrance: "Entrance exam", "govt-jobs": "Government exam" };
      fetch("/api/catalog/bodies").then((r) => r.json()).then((d: { bodies: B[] }) => {
        const ids = [...new Set(d.bodies.map((b) => b.category_id))].sort((a, b) => Object.keys(NAMES).indexOf(a) - Object.keys(NAMES).indexOf(b));
        setBodyList(d.bodies); setCats(ids.map((id) => ({ id, name: NAMES[id] || id }))); setCat((x) => x || ids[0] || "");
      }).catch(() => setListErr(true)); // the picker says so and offers a retry, instead of "Loading…" forever
      return;
    }
    if (!sb) return;
    Promise.all([fetchAll<{ id: string; name: string }>(sb, "categories", "id,name", "sort"), fetchAll<B>(sb, "bodies", "id,name,short_name,category_id")])
      .then(([c, b]) => { setCats(c); setBodyList(b); setCat((x) => x || c.find((k) => /univers/i.test(k.name))?.id || c[0]?.id || ""); }).catch(() => setListErr(true));
  }, [admin, sb, listTry]);
  useEffect(() => { try { localStorage.removeItem("rw-up-body"); } catch { /* private mode */ } }, []); // the old "which university" choice, no longer asked
  useEffect(() => { sb.auth.getSession().then(({ data }) => setSession(data.session)); const { data: s } = sb.auth.onAuthStateChange((_e, x) => setSession(x)); return () => s.subscription.unsubscribe(); }, [sb]);

  const patch = useCallback((k: string, p: Partial<Job>) => setJobs((j) => j.map((x) => (x.key === k ? { ...x, ...p } : x))), []);
  // the student said where an unclear upload belongs: file it now (null = done, otherwise what went wrong)
  const place = useCallback(async (j: Job, p: Placed): Promise<string | null> => {
    if (!session || !j.ask) return "Please sign in again.";
    const r = await fetch("/api/upload/place", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ itemId: j.ask.itemId, ...p }) }).catch(() => null);
    const d = (await r?.json().catch(() => ({}))) as { status?: string; paperId?: string | null; where?: string; error?: string } | undefined;
    if (!r || !r.ok || !d?.status) return d?.error || "Couldn’t save that. Please try again.";
    if (d.status === "published") patch(j.key, { state: "published", msg: "Published", paperId: d.paperId || null, where: d.where, ask: undefined });
    else if (d.status === "duplicate") patch(j.key, { state: "duplicate", msg: "Already on the site", paperId: d.paperId || null, where: d.where, ask: undefined });
    else patch(j.key, { msg: "Thanks — we’ll add your course and file it", ask: undefined });
    return null;
  }, [session, patch]);
  const cancel = useCallback((keys: string[]) => {
    for (const k of keys) { stopped.current.add(k); xhrs.current.get(k)?.abort(); }
    setJobs((j) => j.map((x) => (keys.includes(x.key) && x.state === "wait" ? { ...x, state: "cancelled", msg: "Cancelled" } : x)));
  }, []);
  const newJob = (p: Partial<Job> & Pick<Job, "name" | "kind">): Job => ({ key: uid(), files: [], state: "wait", msg: "Waiting", pct: 0, step: "prepare", bodyId: fromRef.current || undefined, ...p });

  const add = async (list: FileList | null) => {
    if (!list) return; const files = Array.from(list); const nj: Job[] = [];
    for (const z of files.filter(isZip)) {
      if (!admin) { nj.push(newJob({ name: z.name, kind: "pdf", state: "error", msg: "ZIP files are for admins — please upload the PDFs" })); continue; }
      setUnzipping(`Opening ${z.name}…`);
      try {
        const JSZip = (await import("jszip")).default; const zip = await JSZip.loadAsync(z);
        const entries = Object.values(zip.files).filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name) && isPdf(e.name))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if (!entries.length) nj.push(newJob({ name: z.name, kind: "pdf", state: "error", msg: "No PDFs inside this ZIP" }));
        for (const e of entries) nj.push(newJob({ name: base(e.name), kind: "pdf", load: async () => new File([await e.async("blob")], base(e.name), { type: "application/pdf" }) }));
      } catch { nj.push(newJob({ name: z.name, kind: "pdf", state: "error", msg: "Couldn’t open this ZIP" })); }
    }
    setUnzipping("");
    for (const f of files.filter((f) => isPdf(f.name, f.type))) nj.push(newJob({ name: f.name, kind: "pdf", files: [f], ...(f.size > MAX ? { state: "error" as State, msg: "Larger than 40 MB" } : {}) }));
    const imgs = files.filter((f) => isImg(f.name, f.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (imgs.length) nj.push(newJob({ name: imgs.length === 1 ? imgs[0].name : `${imgs.length} photos · one paper`, kind: "images", files: imgs.slice(0, 40) }));
    const other = files.filter((f) => !isZip(f) && !isPdf(f.name, f.type) && !isImg(f.name, f.type)).length;
    if (other) nj.push(newJob({ name: `${other} other file${other > 1 ? "s" : ""}`, kind: "pdf", state: "error", msg: "Only PDFs, photos" + (admin ? " or ZIPs" : "") }));
    if (nj.some((x) => x.state === "wait")) setGo(false); // new papers wait for Start / Upload, so the form can be checked first
    setJobs((j) => [...j, ...nj]);
  };
  // files handed over from admin "Add papers" (dropped there first)
  const handed = useRef(false);
  useEffect(() => { if (!initial?.length || handed.current) return; handed.current = true; const dt = new DataTransfer(); initial.forEach((f) => dt.items.add(f)); void add(dt.files); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(async (job: Job, token: string) => {
    let pct = 0, step: Step = "prepare", gotText = false, aiAt = 0, expect = 6000; const t0 = Date.now();
    const show = (p: Partial<Job>) => { if (p.pct !== undefined) p.pct = pct = Math.max(pct, Math.min(99, p.pct)); if (p.step) step = p.step; patch(job.key, p); };
    const creep = setInterval(() => { // while the AI is thinking, before it starts writing
      if (step !== "ai" || gotText || !aiAt) return; const s = (Date.now() - aiAt) / 1000;
      show({ pct: 32 + 20 * (1 - Math.exp(-s / 12)), detail: s < 3 ? "Handing the pages to the AI" : "AI is reading the pages" });
    }, 400);
    const stop = () => { if (stopped.current.has(job.key)) throw new Error("Cancelled"); };
    try {
      show({ state: "busy", step: "prepare", pct: 1, msg: "Opening" });
      const file = job.load ? await job.load() : job.files[0];
      const say = (m: string) => { const k = m.match(/(\d+) of (\d+)/); show({ detail: m.replace(/…$/, ""), ...(k ? { pct: 2 + 8 * (Number(k[1]) / Number(k[2])) } : {}) }); };
      let lines: Line[] | undefined; let pages = 1; let canvases: HTMLCanvasElement[] = [];
      if (job.kind === "pdf") { const t = await pdfText(file, say); pages = t.pages; if (!t.scanned) lines = t.lines; canvases = await pdfPages(t.bytes, say); } // page images too: the AI cuts the diagrams out of them
      else { say(job.scanned ? "Preparing pages" : "Straightening photos"); canvases = await photosToPages(job.files, { straighten: !job.scanned }); }
      stop(); if (canvases.length) pages = canvases.length;
      expect = pages * 2600;
      let filePath: string | undefined;
      if (admin && keepRef.current && job.kind === "pdf" && sb) {
        show({ detail: "Saving the original PDF" }); filePath = `uploads/${new Date().getFullYear()}/${crypto.randomUUID()}.pdf`;
        filePath = await uploadPaperFile(sb, filePath, file);
      }
      const send = (payload: object) => {
        stop();
        const body = JSON.stringify({ pages, fileName: job.name, filePath, fileSize: filePath ? file.size : undefined, ...(job.bodyId ? { bodyId: job.bodyId } : {}), bodyName: job.bodyName, year: job.year, course: job.course, subject: job.subject, ...payload });
        const t = Date.now(); let total = body.length;
        show({ step: "upload", pct: 10, msg: "Uploading", detail: `0 KB of ${mb(total)}` });
        return post(token, body, {
          up: (sent, tot) => { total = tot; const s = Math.max(0.2, (Date.now() - t) / 1000); show({ step: "upload", pct: 10 + 20 * (sent / tot), detail: `${mb(sent)} of ${mb(tot)} · ${mb(sent / s)}/s` }); },
          sent: () => { const s = Math.max(0.1, (Date.now() - t) / 1000); aiAt = aiAt || Date.now(); show({ step: "ai", pct: 32, msg: "Reading", sent: `↑ ${mb(total)} in ${s.toFixed(1)} s · ${mb(total / s)}/s`, detail: "Handing the pages to the AI" }); },
          xhr: (x) => xhrs.current.set(job.key, x),
          ev: (e) => {
            if (e.t === "received") {
              show({ received: true }); if (!admin) sfx("ok"); if (!admin && shouldAsk()) setAsk((a) => (a === "no" ? "show" : a));
              if (!admin) { // a toast, not a panel that sits under the form; and the form is ready for the next paper
                toast("Thanks! Paper received — we'll tell you when it's live", "धन्यवाद! पेपर मिल गया — लाइव होते ही बताएंगे", { ok: true, ms: 5000 });
                setSubj(""); setYr("");
              }
              // the result comes back as a pop-up anywhere on Rewind (components/UploadNotices), even after leaving this page
              if (!admin) { try { localStorage.setItem("rw-up-pending", String(Date.now())); } catch { /* private mode */ } window.dispatchEvent(new Event("rw-upload-sent")); }
            }
            if (e.t === "ai") { gotText = true; const f = Math.min(0.97, (e.chars || 0) / expect); if (f > 0.85) expect *= 1.25;
              show({ step: "ai", pct: 52 + 40 * f, detail: e.q ? `${e.q} question${e.q === 1 ? "" : "s"} typed so far` : "Typing out the paper" }); }
            if (e.t === "stage" && e.stage === "figures") show({ step: "ai", pct: 93, detail: "Cutting out the diagrams" });
            if (e.t === "stage" && e.stage === "filing") show({ step: "file", pct: 95, msg: "Filing", detail: "Finding board, course, subject and year" });
          },
        });
      };
      let { http, d } = await send({ ...(lines ? { lines } : {}), ...(canvases.length ? { images: pagesToJpeg(canvases) } : {}) });
      let aiNote = "";
      if (http < 400 && d.needOcr) {
        aiNote = String(d.aiError || ""); gotText = true; show({ step: "ai", detail: "Using the basic scanner" });
        const ocr = await ocrPages(canvases, (m) => { const k = m.match(/(\d+) of (\d+)/); show({ detail: m.replace(/…$/, ""), ...(k ? { pct: 32 + 55 * (Number(k[1]) - 1) / Number(k[2]) } : {}) }); });
        ({ http, d } = await send({ lines: ocr }));
      }
      stop();
      if (http >= 400 || d.error) throw new Error(String(d.error || `Error ${http}`));
      const secs = Math.round((Date.now() - t0) / 1000);
      const note = admin && (aiNote || d.aiError) ? ` · basic scanner (AI: ${aiNote || d.aiError})` : "";
      const fin = { pct: 100, detail: "", secs, where: String(d.where || "") || undefined, paperId: (d.paperId as string) || null };
      if (d.status === "published") patch(job.key, { ...fin, state: "published", msg: `Published · ${d.questions} questions${note}` });
      else if (d.status === "duplicate") patch(job.key, { ...fin, state: "duplicate", msg: "Already on the site" });
      else if (!admin && d.ask && d.itemId) patch(job.key, { ...fin, state: "review", msg: "Almost done", ask: { itemId: String(d.itemId), ...(d.ask as Omit<Ask, "itemId">) } });
      else patch(job.key, { ...fin, state: "review", msg: admin ? `To check: ${d.reason}${note}` : d.busy ? "Saved — our reader is busy right now, we’ll finish this soon" : "Received — we’ll file it after a quick check" });
    } catch (e) {
      if (stopped.current.has(job.key)) patch(job.key, { state: "cancelled", msg: "Cancelled", detail: "" });
      else { sfx("wrong"); patch(job.key, { state: "error", msg: (e as Error).message || "Something went wrong", detail: "" }); }
    } finally { clearInterval(creep); xhrs.current.delete(job.key); }
  }, [admin, sb, patch]);

  useEffect(() => { // start waiting jobs, up to LIMIT at a time (admin: once Start is pressed)
    if (!session || !go) return;
    const free = LIMIT - running.current.size; if (free <= 0) return;
    for (const job of jobs.filter((j) => j.state === "wait" && !running.current.has(j.key)).slice(0, free)) {
      running.current.add(job.key);
      run(job, session.access_token).finally(() => { running.current.delete(job.key); setJobs((j) => [...j]); });
    }
  }, [jobs, session, run, LIMIT, go]);

  const sum = useMemo(() => {
    const c = { all: jobs.length, done: 0, published: 0, review: 0, duplicate: 0, error: 0, cancelled: 0, received: 0 };
    for (const j of jobs) { if (j.state !== "wait" && j.state !== "busy") c.done++; else if (j.received) c.received++; if (j.state in c) (c as Record<string, number>)[j.state]++; }
    return c;
  }, [jobs]);

  const guess = session === undefined ? (signedIn ?? admin) : !!session;
  if (session === null || (session === undefined && !guess)) return ( // shaped like the upload box it stands in for
    <div className="up-card up-signin">
      <span className="up-ico" aria-hidden><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></span>
      <b>Sign in to upload</b>
      <span className="up-muted">Your name goes on every paper you share.</span>
      <Link className="btn btn-primary" href="/account?mode=signin&next=/upload">Sign in</Link>
    </div>
  );
  const busy = sum.done < sum.all;
  // a student's paper leaves this page once it reaches us: what happens to it next is told in a pop-up, not here
  const shown = admin ? jobs : jobs.filter((j) => !j.received);
  const got = admin ? 0 : jobs.filter((j) => j.received).length;
  const sending = shown.some((j) => j.state === "wait" || j.state === "busy");
  return (
    <div className="up">
      {!admin && <fieldset className="up-form">
        <legend><span className="up-n" aria-hidden>1</span>About this paper</legend>
        <div className="up-row">
          <label className="up-f"><span>Type</span><select value={cat} onChange={(e) => { setCat(e.target.value); setFromId(""); setQ(""); }}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <div className="up-f grow up-cb" ref={pickRef} onKeyDown={(e) => { if (e.key === "Escape" && pickOpen) { e.stopPropagation(); setPickOpen(false); } }}>
            <span id="up-cb-l">University, board or exam <i aria-hidden="true">*</i></span>
            <button type="button" className={`up-cb-btn${fromId ? "" : " ph"}`} aria-haspopup="listbox" aria-expanded={pickOpen} aria-labelledby="up-cb-l up-cb-v" disabled={!bodyList.length && !listErr} onClick={() => { if (listErr) { setListErr(false); setListTry((n) => n + 1); return; } setQ(""); setPickOpen((o) => !o); }}>
              <span id="up-cb-v">{fromId === OTHER ? "Not in the list" : (bodyList.find((b) => b.id === fromId) && bodyText(bodyList.find((b) => b.id === fromId)!)) || (!bodyList.length ? (listErr ? "Couldn't load the list. Tap to try again" : "Loading…") : `Choose (${inCat.length})`)}</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {pickOpen && <div className="up-cb-pop">
              <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or short name" aria-label="Search the list" />
              <div className="up-cb-list" role="listbox" aria-labelledby="up-cb-l">
                {inCat.map((b) => <button key={b.id} type="button" role="option" aria-selected={fromId === b.id} className={fromId === b.id ? "on" : ""} onClick={() => pickBody(b.id)}>{bodyText(b)}{b.category_id !== cat && <em className="up-cb-cat">{cats.find((c) => c.id === b.category_id)?.name}</em>}</button>)}
                {!inCat.length && <p className="up-cb-none">Nothing matches &ldquo;{q.trim()}&rdquo;</p>}
                <button type="button" role="option" aria-selected={fromId === OTHER} className="up-cb-other" onClick={() => pickBody(OTHER)}>Not in the list — type its name</button>
              </div>
            </div>}
          </div>
        </div>
        {fromId === OTHER && <label className="up-f"><span>Its full name <i aria-hidden="true">*</i></span><input required value={other} onChange={(e) => setOther(e.target.value)} maxLength={120} placeholder="e.g. Ranchi University" /></label>}
        <div className="up-row">
          <label className="up-f"><span>Year <i aria-hidden="true">*</i></span><select required value={yr} onChange={(e) => setYr(e.target.value)}><option value="">Choose</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
          <label className="up-f"><span>Course or class <small>optional</small></span><input value={course} onChange={(e) => setCourse(e.target.value)} maxLength={80} placeholder="e.g. BCA, Class 12" /></label>
          <label className="up-f"><span>Subject <small>optional</small></span><input value={subj} onChange={(e) => setSubj(e.target.value)} maxLength={120} placeholder="e.g. Physics" /></label>
        </div>
      </fieldset>}
      {!admin && <h3 className="up-h"><span className="up-n" aria-hidden>2</span>Add the pages</h3>}
      <div className="up-add">
      <label className={`up-drop${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <input type="file" accept={`application/pdf,.pdf,image/*${admin ? ",.zip,application/zip" : ""}`} multiple onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <span className="up-ico" aria-hidden><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M6 10l6-6 6 6" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg></span>
        <b>{unzipping || (over ? "Drop to upload" : "Choose photos or a PDF")}</b>
        <span className="up-muted">{admin ? "PDFs, photos or a ZIP of PDFs" : "All pages of one paper. Blurry is fine."}</span>
      </label>
      <button type="button" className="up-scan" onClick={() => setScanning(true)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></svg>
        {admin ? "Scan pages with the camera" : "Scan with camera"}
      </button>
      </div>
      {scanning && <Scanner onClose={() => setScanning(false)} onDone={(files) => {
        setScanning(false); setGo(false); // waits for Upload, like dropped files
        setJobs((j) => [...j, newJob({ name: files.length === 1 ? "Scanned page" : `${files.length} scanned pages · one paper`, kind: "images", files, scanned: true })]);
      }} />}
      {admin && <label className="up-keep"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep the original PDF too</label>}
      {admin && <div className="up-from" role="group" aria-label="Where these papers are from">
        <span>From</span>
        <div className="up-from-pick">
          <select value={cat} onChange={(e) => { setCat(e.target.value); setFromId(""); setQ(""); }} aria-label="Type">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the list" />
          <select value={fromId} onChange={(e) => setFromId(e.target.value)} aria-label="University, board or exam">
            <option value="">{inCat.length ? `Choose (${inCat.length})` : "Nothing matches"}</option>
            {inCat.map((b) => <option key={b.id} value={b.id}>{b.short_name ? `${b.name} (${b.short_name})` : b.name}</option>)}
          </select>
        </div>
        <small>Used only for papers that don't print it themselves.</small>
      </div>}
      {!admin && !go && jobs.some((j) => j.state === "wait") && (<div className="up-go">
        <button type="button" className="btn btn-primary up-start" disabled={!ready} onClick={start}>Upload {jobs.filter((j) => j.state === "wait").length === 1 ? "paper" : `${jobs.filter((j) => j.state === "wait").length} papers`}</button>
        {!ready && <small role="status">Choose the university, board or exam and the year first.</small>}</div>)}
      {admin && !go && jobs.some((j) => j.state === "wait") && (
        <button type="button" className="btn btn-primary up-start" onClick={start}>
          Start {jobs.filter((j) => j.state === "wait").length} paper{jobs.filter((j) => j.state === "wait").length === 1 ? "" : "s"}{fromName ? ` · ${fromName}` : ""}
        </button>)}

      {admin && sum.all > 1 && (
        <div className="up-sum">
          <div className="up-sum-top"><b>{sum.done} of {sum.all} done</b>
            <span className="up-tags">{sum.published > 0 && <i className="ok">{sum.published} published</i>}{sum.review > 0 && <i className="rv">{sum.review} {admin ? "to check" : "in review"}</i>}{sum.duplicate > 0 && <i>{sum.duplicate} already here</i>}{sum.error > 0 && <i className="er">{sum.error} failed</i>}{sum.cancelled > 0 && <i>{sum.cancelled} cancelled</i>}</span></div>
          <div className={`up-bar${busy ? " busy" : " done"}`}><i style={{ width: `${Math.round(100 * (sum.done + jobs.filter((j) => j.state === "busy").reduce((a, j) => a + j.pct / 100, 0)) / sum.all)}%` }} /></div>
          <div className="up-sum-acts">
            {busy && <button className="up-link danger" onClick={() => { const left = jobs.filter((j) => j.state === "wait" || j.state === "busy"); if (left.length > 5 && !window.confirm(`Cancel the ${left.length} papers that haven’t finished? Papers already published stay.`)) return; cancel(left.map((j) => j.key)); }}>Cancel all remaining</button>}
            {!busy && <button className="up-link" onClick={() => setJobs([])}>Clear list</button>}
          </div>
        </div>
      )}

      {!admin && got > 0 && !sending && ask !== "no" && (
        <div className="up-ask">
          {ask === "show" ? (<>
            <span className="up-ask-ico" aria-hidden><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg></span>
            <b>Get notified when it&apos;s live?</b>
            <p>We&apos;ll tell you on your phone.</p>
            <button className="btn btn-primary" onClick={async () => { const ok = session ? await askAndSubscribe(session.access_token).catch(() => false) : false; setAsk(ok ? "on" : "no"); }}>Turn on notifications</button>
            <button className="up-link" onClick={() => { import("@/lib/push").then((m) => m.markAsked()); setAsk("no"); }}>Not now</button>
          </>) : <b className="up-ask-on">✓ Notifications on</b>}
        </div>
      )}
      {!admin && !sending && shown.some((j) => j.state === "error") && (
        <div className="up-out bad">
          <div><b>That didn&apos;t upload.</b><p>Check the reason under the file below, then tap Retry. A clearer photo or a smaller PDF usually fixes it.</p></div></div>
      )}
      {admin && !busy && jobs.length > 0 && (sum.published + sum.review > 0 ? (
        <div className="up-out ok">
          <div><b>{sum.published + sum.review === 1 ? "Thank you! Your paper is in." : `Thank you! ${sum.published + sum.review} papers are in.`}</b>
            <p>{sum.review > 0 && !admin ? "We'll give it a quick check and file it under the right board, subject and year. It will be credited to you." : "It's live for every student now."}</p>
            {!admin && <Link className="up-link" href="/leaderboard">See the leaderboard →</Link>}</div></div>
      ) : sum.error > 0 ? (
        <div className="up-out bad">
          <div><b>That didn&apos;t upload.</b><p>Check the reason under the file below, then tap Retry. A clearer photo or a smaller PDF usually fixes it.</p></div></div>
      ) : null)}

      {shown.length > 0 && <ul className="up-list">{shown.map((j) => <Row key={j.key} j={j} admin={admin} onPlace={(p) => place(j, p)} onRemove={() => setJobs((x) => x.filter((y) => y.key !== j.key))} onCancel={() => cancel([j.key])} onRetry={() => { stopped.current.delete(j.key); patch(j.key, { state: "wait", msg: "Waiting", pct: 0, step: "prepare", detail: "", sent: undefined }); }} />)}</ul>}

    </div>
  );
}

function Row({ j, admin, onPlace, onRemove, onRetry, onCancel }: { j: Job; admin: boolean; onPlace: (p: Placed) => Promise<string | null>; onRemove: () => void; onRetry: () => void; onCancel: () => void }) {
  const done = j.state === "published" || j.state === "duplicate" || j.state === "review";
  const ci = STEPS.findIndex((s) => s[0] === j.step);
  const pct = Math.round(done ? 100 : j.pct);
  const badge = { wait: ["Waiting", ""], busy: [`${pct}%`, "on"], published: ["Published", "ok"], duplicate: ["Already here", ""], review: [admin ? "To check" : j.ask ? "One step left" : "In review", "rv"], error: ["Failed", "er"], cancelled: ["Cancelled", ""] }[j.state];
  return (
    <li className={`up-row s-${j.state}`}>
      <div className="up-row-top">
        <span className="up-file" aria-hidden>{j.kind === "images" ? "IMG" : "PDF"}</span>
        <div className="up-name"><b title={j.name}>{j.name}</b>{j.where && <span>{j.where}</span>}</div>
        <span className={`up-badge ${badge[1]}`}>{badge[0]}</span>
        {(j.state === "wait" || (j.state === "busy" && !j.received)) && <button className="up-x" aria-label="Cancel" title="Cancel" onClick={onCancel}>✕</button>}
      </div>
      {j.state === "busy" && (<>
        <div className="up-steps">{STEPS.map(([k, label], i) => <span key={k} className={i < ci ? "ok" : i === ci ? "on" : ""}>{label}</span>)}</div>
        <div className="up-bar busy" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
        <div className="up-meta"><span>{j.detail || "\u00a0"}</span>{j.sent && admin && <span className="up-sent">{j.sent}</span>}</div>
      </>)}
      {(done || j.state === "error" || j.state === "cancelled") && (
        <div className="up-end">
          <span className="up-msg">{j.msg}{admin && j.secs !== undefined ? ` · ${j.secs}s` : ""}{admin && j.sent ? ` · ${j.sent}` : ""}</span>
          <span className="up-acts">
            {j.paperId && <Link className="btn btn-sm" href={`/paper/${j.paperId}`}>Open</Link>}
            {(j.state === "error" || j.state === "cancelled") && (j.files.length > 0 || j.load) && <button className="btn btn-sm" onClick={onRetry}>Retry</button>}
            <button className="up-x" aria-label="Remove" onClick={onRemove}>✕</button>
          </span>
        </div>
      )}
      {j.state === "review" && j.ask && <PlaceForm ask={j.ask} onPlace={onPlace} />}
    </li>
  );
}
