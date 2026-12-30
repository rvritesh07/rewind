"use client";
// "Go to…": every admin page by name, or straight to a paper or a student by what you type. Opens with Ctrl/⌘ K.
import { useEffect, useRef, useState } from "react";
export default function Jump({ places, go, people, papers }: { places: [to: string, name: string][]; go: (to: string) => void; people: boolean; papers: boolean }) {
  const [q, setQ] = useState(""); const [i, setI] = useState(0); const box = useRef<HTMLDialogElement>(null);
  const open = () => { setQ(""); setI(0); box.current?.showModal(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (!box.current?.open && !document.querySelector("dialog[open]")) open(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const w = q.trim(), hit = places.filter(([, n]) => n.toLowerCase().includes(w.toLowerCase()));
  const list: [string, string][] = [...hit, ...(w.length > 1 ? [...(papers ? [[`manage?q=${encodeURIComponent(w)}`, `Papers matching “${w}”`]] : []), ...(people ? [[`students?q=${encodeURIComponent(w)}`, `Students matching “${w}”`]] : [])] as [string, string][] : [])];
  const at = Math.min(i, list.length - 1), pick = (to?: string) => { if (!to) return; box.current?.close(); go(to); };
  return (<>
    <button type="button" className="jp-open" onClick={open}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zm5-2 4 4" /></svg><span>Search or go to…</span><kbd>Ctrl K</kbd></button>
    <dialog ref={box} className="jp" aria-label="Search or go to" onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
      <input type="search" autoFocus value={q} placeholder="A page, a paper or a student" aria-label="A page, a paper or a student" onChange={(e) => { setQ(e.target.value); setI(0); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setI(Math.max(0, Math.min(list.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))); } if (e.key === "Enter") { e.preventDefault(); pick(list[at]?.[0]); } }} />
      <ul>{list.map(([to, n], k) => <li key={to}><button type="button" tabIndex={-1} className={k === at ? "on" : undefined} onPointerMove={() => setI(k)} onClick={() => pick(to)}>{n}</button></li>)}{!list.length && <li className="hint">Nothing by that name.</li>}</ul>
    </dialog>
  </>);
}
