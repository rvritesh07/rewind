"use client";
// Revi's answer key, exported: a print-ready page (save as PDF), a Word file, or plain text. Same order and shape as on
// screen: sections, then each question with its marks and options, then the answer (steps, tip). Built on the phone,
// nothing is sent anywhere.

export type KeyQ = { n: string; text: string; marks?: number; options?: string[]; section?: string; md: string };
export type Key = { title: string; sub?: string; qs: KeyQ[]; hi?: boolean };

// "a) TCP" printed under the letter a. → "TCP": the paper's own letter is dropped when it matches the list's
export const optText = (o: string, k: number) => {
  const m = /^\s*(?:\(([a-h])\)|([a-h])[).])\s+/i.exec(o);
  return m && (m[1] || m[2]).toLowerCase() === String.fromCharCode(97 + k) ? o.slice(m[0].length) : o;
};
const L = (k: number) => String.fromCharCode(97 + k);
// "(ii) Which protocol…" under the number ii → "Which protocol…": the number isn't printed twice
export const qText = (q: { n: string; text: string }) => {
  const n = q.n.replace(/^Q\.?\s*/i, "").trim().toLowerCase(); const m = /^\s*(?:Q\.?\s*)?\(?([0-9]{1,3}|[ivxlc]{1,6}|[a-h])\s*[).:]\s*/i.exec(q.text);
  return m && m[1].toLowerCase() === n ? q.text.slice(m[0].length) : q.text;
};

// LaTeX the answers use, as plain characters (Word and text files can't typeset it): ½mv² instead of \frac{1}{2}mv^2
const SUP: Record<string, string> = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "+": "⁺", "-": "⁻", n: "ⁿ" };
const SUB: Record<string, string> = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉" };
const SYM: Record<string, string> = { times: "×", cdot: "·", div: "÷", pm: "±", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", to: "→", rightarrow: "→",
  infty: "∞", pi: "π", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", lambda: "λ", mu: "μ", sigma: "σ", Sigma: "Σ", omega: "ω", Omega: "Ω", phi: "φ",
  degree: "°", circ: "°", int: "∫", sum: "Σ", partial: "∂", therefore: "∴", because: "∵", cdots: "⋯", ldots: "…", quad: " ", qquad: "  " };
export function plainMath(s: string) {
  let t = s;
  for (let i = 0; i < 4; i++) t = t.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_m, a: string, b: string) => (a === "1" && b === "2" ? "½" : `${/^\w+$/.test(a) ? a : `(${a})`}/${/^\w+$/.test(b) ? b : `(${b})`}`));
  t = t.replace(/\\sqrt\{([^{}]*)\}/g, (_m, a: string) => `√${/^\w+$/.test(a) ? a : `(${a})`}`)
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\^\{([^{}]*)\}|\^(\w)/g, (m, a?: string, b?: string) => { const x = a ?? b ?? ""; return [...x].every((c) => SUP[c]) ? [...x].map((c) => SUP[c]).join("") : `^(${x})`; })
    .replace(/_\{([^{}]*)\}|_(\w)/g, (m, a?: string, b?: string) => { const x = a ?? b ?? ""; return [...x].every((c) => SUB[c]) ? [...x].map((c) => SUB[c]).join("") : `_${x}`; })
    .replace(/\\([A-Za-z]+)/g, (m, w: string) => SYM[w] ?? w).replace(/\\[,;! ]/g, " ").replace(/[{}]/g, "");
  return t.replace(/\s+/g, " ").trim();
}
const unMath = (md: string) => md.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g, (_m, a, b, c, d) => plainMath(a ?? b ?? c ?? d ?? ""));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";
const words = (hi?: boolean) => hi
  ? { key: "उत्तर कुंजी", ans: "उत्तर", marks: (n: number) => `${n} अंक`, foot: "Revi (Rewind) द्वारा बनाए गए उत्तर। Revi से गलती हो सकती है — ज़रूरी उत्तर अपनी किताब या शिक्षक से जाँच लें।" }
  : { key: "Answer key", ans: "Answer", marks: (n: number) => `${n} mark${n === 1 ? "" : "s"}`, foot: "Answers by Revi on Rewind. Revi can make mistakes — check important answers with your book or teacher." };

/** The answer key as one HTML page: for printing to PDF (maths typeset) or as a Word file (maths as plain characters). */
async function html(k: Key, word: boolean) {
  const [{ renderToStaticMarkup }, { default: Md, mathOut }] = await Promise.all([import("react-dom/server"), import("./Md")]); // loaded only when exporting
  const w = words(k.hi); let sec: string | undefined;
  const body = k.qs.map((q) => {
    const head = q.section && q.section !== sec ? `<h2>${esc(q.section)}</h2>` : ""; sec = q.section;
    const opts = q.options?.length ? `<ol type="a" class="opts">${q.options.map((o, i) => `<li>${esc(optText(o, i))}</li>`).join("")}</ol>` : "";
    mathOut.v = "mathml"; const ans = renderToStaticMarkup(<Md text={word ? unMath(q.md) : q.md} />); mathOut.v = "html";
    return `${head}<section class="q"><p class="qt"><b>Q${esc(q.n.replace(/^Q\.?\s*/i, ""))}.</b> ${esc(qText(q)).replace(/\n/g, "<br>")}${q.marks ? ` <span class="mk">[${w.marks(q.marks)}]</span>` : ""}</p>${opts}<div class="ans"><p class="lbl">${w.ans}</p>${ans}</div></section>`;
  }).join("");
  const css = `body{font-family:${word ? "Calibri,Arial" : "-apple-system,Segoe UI,Roboto,Arial"},sans-serif;color:#111;line-height:1.5;max-width:760px;margin:0 auto;padding:28px 22px;font-size:11.5pt}
h1{font-size:20pt;margin:0}.sub{color:#555;margin:4px 0 0}.top{border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:8px}
h2{font-size:12.5pt;text-transform:uppercase;letter-spacing:.06em;color:#444;margin:26px 0 4px;border-bottom:1px solid #ccc;padding-bottom:4px}
.q{padding:14px 0;border-bottom:1px solid #e3e3e3;page-break-inside:avoid}.qt{margin:0 0 6px;font-weight:600}.mk{color:#666;font-weight:400;font-size:10pt}
.opts{margin:4px 0 8px 22px;padding:0}.opts li{margin:2px 0}
.ans{background:#f6f7f9;border:1px solid #e3e5ea;border-radius:8px;padding:8px 14px;margin-top:6px}.lbl{margin:0 0 2px;font-size:9pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#666}
.ans p{margin:4px 0}.ans table{border-collapse:collapse;margin:6px 0}.ans td,.ans th{border:1px solid #ccc;padding:3px 8px}.ans blockquote{margin:6px 0;padding-left:10px;border-left:3px solid #ccc;color:#444}
h2{break-after:avoid;page-break-after:avoid}.ans .md>:first-child{margin-top:0}.ans .md>:last-child{margin-bottom:0}.ans h4{margin:4px 0;font-size:inherit}
.foot{margin-top:22px;color:#666;font-size:9.5pt}@page{margin:16mm}@media print{body{padding:0}}`;
  const head = `<meta charset="utf-8"><title>${esc(`${w.key} — ${k.title}`)}</title><style>${css}</style>`;
  const page = `<header class="top"><h1>${esc(w.key)}</h1><p class="sub">${esc(k.title)}${k.sub ? ` · ${esc(k.sub)}` : ""}</p></header>${body}<p class="foot">${esc(w.foot)} · ${new Date().toLocaleDateString(k.hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>`;
  return word ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head>${head}</head><body>${page}</body></html>`
    : `<!doctype html><html lang="${k.hi ? "hi" : "en"}"><head><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head><body>${page}<script>addEventListener("load",function(){setTimeout(function(){print()},400)})</script></body></html>`;
}

/** Plain text: numbered questions, lettered options, the answer under each. Markdown marks dropped, maths as characters. */
function text(k: Key) {
  const w = words(k.hi); let sec: string | undefined; const out = [`${w.key.toUpperCase()} — ${k.title}${k.sub ? ` (${k.sub})` : ""}`, ""];
  for (const q of k.qs) {
    if (q.section && q.section !== sec) { out.push("", q.section.toUpperCase(), "-".repeat(Math.min(40, q.section.length))); sec = q.section; }
    out.push("", `Q${q.n.replace(/^Q\.?\s*/i, "")}. ${qText(q)}${q.marks ? ` [${w.marks(q.marks)}]` : ""}`);
    q.options?.forEach((o, i) => out.push(`   ${L(i)}) ${optText(o, i)}`));
    const a = unMath(q.md).replace(/\*\*|__/g, "").replace(/(^|\s)[*_]([^*_\n]+)[*_]/g, "$1$2").replace(/^#+\s*/gm, "").replace(/^>\s?/gm, "  ").replace(/^\|?\s*:?-{2,}.*$/gm, "").replace(/\|/g, " | ");
    out.push(`${w.ans}:`, ...a.split("\n").map((l) => `  ${l}`.trimEnd()));
  }
  out.push("", "—", w.foot);
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

function save(name: string, type: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export async function exportKey(k: Key, as: "pdf" | "word" | "text") {
  const name = `${slug(k.title)}-answer-key`;
  if (as === "text") return save(`${name}.txt`, "text/plain;charset=utf-8", text(k));
  if (as === "word") return save(`${name}.doc`, "application/msword", `﻿${await html(k, true)}`);
  // PDF: the phone's own "Save as PDF" from a print-ready page (keeps the maths typeset, no library to download)
  const url = URL.createObjectURL(new Blob([await html(k, false)], { type: "text/html" }));
  const win = window.open(url, "_blank"); if (!win) location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}
