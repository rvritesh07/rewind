"use client";
// Revi's answer key, exported: a real PDF (drawn on the phone), a Word file (.docx), or plain text. Same order and shape as on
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
// options that print their own labels after tidying ("(i) FTP", "(ii) SMTP"): shown as printed, no a. b. in front
export const ownLabels = (o: string[]) => o.length > 0 && o.every((x, k) => /^\s*\(?(?:viii|vii|vi|iv|v|ix|x|iii|ii|i|[a-h])\)?[).]?\s/i.test(optText(x, k)));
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

/** The answer key drawn as a page (A4 wide) and saved as a real PDF: maths typeset, tables fit the page width. */
async function pdf(k: Key, name: string) {
  const [{ renderToStaticMarkup }, { default: Md }, { A4W, drawPdf }] = await Promise.all([import("react-dom/server"), import("./Md"), import("../pdfDraw")]); // loaded only when exporting
  const w = words(k.hi); let sec: string | undefined;
  const body = k.qs.map((q) => {
    const head = q.section && q.section !== sec ? `<h2>${esc(q.section)}</h2>` : ""; sec = q.section;
    const opts = q.options?.length ? `<ol type="a" class="opts${ownLabels(q.options) ? " own" : ""}">${q.options.map((o, i) => `<li>${esc(optText(o, i))}</li>`).join("")}</ol>` : "";
    return `${head}<section class="q"><p class="qt"><b>Q${esc(q.n.replace(/^Q\.?\s*/i, ""))}.</b> ${esc(qText(q)).replace(/\n/g, "<br>")}${q.marks ? ` <span class="mk">[${w.marks(q.marks)}]</span>` : ""}</p>${opts}<div class="ans"><p class="lbl">${w.ans}</p>${renderToStaticMarkup(<Md text={q.md} />)}</div></section>`;
  }).join("");
  // every rule under .rvk, so nothing of the app's own styles changes the page, and nothing here leaks into the app
  const css = `.rvk{font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#111;line-height:1.5;padding:48px 56px;font-size:15px;background:#fff;text-align:left}
.rvk *{box-sizing:border-box}.rvk h1{font-size:26px;margin:0;font-weight:700}.rvk .sub{color:#555;margin:4px 0 0}.rvk .top{border-bottom:2px solid #111;padding-bottom:14px;margin-bottom:8px}
.rvk h2{font-size:14px;text-transform:uppercase;letter-spacing:.06em;color:#444;margin:26px 0 4px;border-bottom:1px solid #ccc;padding-bottom:4px}
.rvk .q{padding:14px 0;border-bottom:1px solid #e3e3e3}.rvk .qt{margin:0 0 6px;font-weight:600}.rvk .mk{color:#666;font-weight:400;font-size:13px}
.rvk .opts{margin:4px 0 8px 24px;padding:0}.rvk .opts li{margin:2px 0}.rvk .opts.own{list-style:none;margin-left:8px}
.rvk .ans{background:#f6f7f9;border:1px solid #e3e5ea;border-radius:8px;padding:10px 16px;margin-top:6px}.rvk .lbl{margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#666}
.rvk .md{max-width:100%;overflow:hidden}.rvk .md p{margin:4px 0}.rvk .md>:first-child{margin-top:0}.rvk .md>:last-child{margin-bottom:0}.rvk .md h4{margin:6px 0 2px;font-size:inherit}
.rvk .md ol,.rvk .md ul{margin:4px 0;padding-left:24px}.rvk .md blockquote{margin:6px 0;padding-left:10px;border-left:3px solid #ccc;color:#444}
.rvk .md-tbl{margin:6px 0}.rvk table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13.5px}.rvk th,.rvk td{border:1px solid #cfd3da;padding:6px 8px;vertical-align:top;overflow-wrap:anywhere;text-align:left}.rvk th{background:#eceef2}
.rvk .foot{margin-top:22px;color:#666;font-size:12px}`;
  const box = document.createElement("div");
  box.style.cssText = `position:fixed;left:-20000px;top:0;width:${A4W}px;background:#fff;z-index:-1`;
  box.innerHTML = `<style>${css}</style><div class="rvk" lang="${k.hi ? "hi" : "en"}"><header class="top"><h1>${esc(w.key)}</h1><p class="sub">${esc(k.title)}${k.sub ? ` · ${esc(k.sub)}` : ""}</p></header>${body}<p class="foot">${esc(w.foot)} · ${new Date().toLocaleDateString(k.hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}</p></div>`;
  document.body.appendChild(box);
  try { await document.fonts.ready; await drawPdf(box.querySelector<HTMLElement>(".rvk")!, name); } finally { box.remove(); }
}

/** A real Word file (.docx): Word, Google Docs and phone document apps all open it. Maths as plain characters. */
async function docx(k: Key) {
  const JSZip = (await import("jszip")).default; const w = words(k.hi);
  const x = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  type Run = { t: string; b?: boolean; i?: boolean; mono?: boolean };
  type P = { runs: Run[]; size?: number; color?: string; ind?: number; hang?: number; before?: number; after?: number; caps?: boolean; line?: "top" | "bottom"; box?: boolean; keep?: boolean };
  const run = (r: Run, o: P) => `<w:r><w:rPr>${r.mono ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : ""}${r.b ? "<w:b/>" : ""}${r.i ? "<w:i/>" : ""}${o.caps ? "<w:caps/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}${o.size ? `<w:sz w:val="${o.size}"/>` : ""}</w:rPr><w:t xml:space="preserve">${x(r.t)}</w:t></w:r>`;
  const par = (o: P) => `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}${o.line ? `<w:pBdr><w:${o.line} w:val="single" w:sz="${o.line === "bottom" ? 12 : 6}" w:space="4" w:color="${o.line === "bottom" ? "222222" : "DDDDDD"}"/></w:pBdr>` : ""}${o.box ? '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="C9CED8"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F4F5F8"/>' : ""}<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 80}"/>${o.ind || o.hang ? `<w:ind w:left="${(o.ind || 0) + (o.hang || 0)}"${o.hang ? ` w:hanging="${o.hang}"` : ""}/>` : ""}</w:pPr>${o.runs.map((r) => run(r, o)).join("")}</w:p>`;
  // **bold**, *italic*, `code` inside a line
  const inline = (s: string): Run[] => { const out: Run[] = []; const re = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|`([^`]+)`/g; let at = 0, m: RegExpExecArray | null;
    while ((m = re.exec(s))) { if (m.index > at) out.push({ t: s.slice(at, m.index) }); out.push(m[1] || m[2] ? { t: m[1] || m[2], b: true } : m[3] ? { t: m[3], i: true } : { t: m[4], mono: true }); at = m.index + m[0].length; }
    if (at < s.length) out.push({ t: s.slice(at) }); return out.length ? out : [{ t: "" }]; };
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const table = (rows: string[][]) => { const n = Math.max(...rows.map((r) => r.length)); const cw = Math.floor(8800 / n);
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblInd w:w="240" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:color="CFD3DA"/>`).join("")}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array.from({ length: n }, () => `<w:gridCol w:w="${cw}"/>`).join("")}</w:tblGrid>${rows.map((r, ri) => `<w:tr>${Array.from({ length: n }, (_v, ci) => `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/>${ri === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="ECEEF2"/>' : ""}</w:tcPr>${par({ runs: inline(r[ci] || "").map((u) => ({ ...u, b: u.b || ri === 0 })), after: 40, before: 40 })}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>${par({ runs: [{ t: "" }], after: 0 })}`; };
  // an answer's Markdown → paragraphs, lists and tables
  const answer = (md: string) => { const out: string[] = []; const lines = unMath(md).split("\n"); let tb: string[][] = [];
    const flush = () => { if (tb.length) { out.push(table(tb)); tb = []; } };
    for (const raw of lines) { const l = raw.trimEnd();
      if (/^\s*\|.*\|\s*$/.test(l)) { if (!/^[\s|:-]+$/.test(l)) tb.push(cells(l)); continue; } // a table row (the |---| line skipped)
      flush(); if (!l.trim()) continue;
      let m: RegExpExecArray | null;
      if ((m = /^\s*#{1,6}\s+(.*)$/.exec(l))) out.push(par({ runs: inline(m[1]).map((r) => ({ ...r, b: true })), ind: 240, before: 80 }));
      else if ((m = /^\s*>\s?(.*)$/.exec(l))) out.push(par({ runs: inline(m[1]).map((r) => ({ ...r, i: true })), ind: 240, color: "555555" }));
      else if ((m = /^(\s*)(\d+[.)]|[-*•])\s+(.*)$/.exec(l))) out.push(par({ runs: [{ t: `${/\d/.test(m[2]) ? m[2].replace(")", ".") : "•"}\t` }, ...inline(m[3])], ind: 240 + Math.min(3, Math.floor(m[1].length / 2)) * 240, hang: 300 }));
      else out.push(par({ runs: inline(l), ind: 240 }));
    }
    flush(); return out.join(""); };
  let sec: string | undefined; const body: string[] = [
    par({ runs: [{ t: w.key, b: true }], size: 40, after: 40 }),
    par({ runs: [{ t: `${k.title}${k.sub ? ` · ${k.sub}` : ""}` }], color: "555555", line: "bottom", after: 240 })];
  for (const q of k.qs) {
    if (q.section && q.section !== sec) { body.push(par({ runs: [{ t: q.section, b: true }], caps: true, color: "444444", size: 24, before: 280, after: 80, line: "bottom", keep: true })); sec = q.section; }
    body.push(par({ runs: [{ t: `Q${q.n.replace(/^Q\.?\s*/i, "")}. `, b: true }, { t: qText(q), b: true }, ...(q.marks ? [{ t: `  [${w.marks(q.marks)}]`, b: false }] : [])], before: 200, after: 80, keep: true }));
    q.options?.forEach((o, i) => body.push(par({ runs: ownLabels(q.options!) ? [{ t: optText(o, i) }] : [{ t: `${L(i)})\t` }, { t: optText(o, i) }], ind: 240, hang: ownLabels(q.options!) ? 0 : 300, after: 20, keep: true })));
    body.push(par({ runs: [{ t: w.ans, b: true }], caps: true, size: 17, color: "666666", ind: 240, before: 120, after: 40, keep: true }), answer(q.md));
  }
  body.push(par({ runs: [{ t: w.foot }], size: 18, color: "666666", before: 360, line: "top" }));
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const z = new JSZip();
  z.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  z.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  z.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Mangal" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${k.hi ? "hi-IN" : "en-IN"}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`);
  z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

/** Plain text: numbered questions, lettered options, the answer under each. Markdown marks dropped, maths as characters. */
function text(k: Key) {
  const w = words(k.hi); let sec: string | undefined; const out = [`${w.key.toUpperCase()} — ${k.title}${k.sub ? ` (${k.sub})` : ""}`, ""];
  for (const q of k.qs) {
    if (q.section && q.section !== sec) { out.push("", q.section.toUpperCase(), "-".repeat(Math.min(40, q.section.length))); sec = q.section; }
    out.push("", `Q${q.n.replace(/^Q\.?\s*/i, "")}. ${qText(q)}${q.marks ? ` [${w.marks(q.marks)}]` : ""}`);
    q.options?.forEach((o, i) => out.push(ownLabels(q.options!) ? `   ${optText(o, i)}` : `   ${L(i)}) ${optText(o, i)}`));
    const a = unMath(q.md).replace(/\*\*|__/g, "").replace(/(^|\s)[*_]([^*_\n]+)[*_]/g, "$1$2").replace(/^#+\s*/gm, "").replace(/^>\s?/gm, "  ").replace(/^\|?\s*:?-{2,}.*$/gm, "").replace(/\|/g, " | ");
    out.push(`${w.ans}:`, ...a.split("\n").map((l) => `  ${l}`.trimEnd()));
  }
  out.push("", "—", w.foot);
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

function save(name: string, data: Blob) {
  const url = URL.createObjectURL(data); const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export async function exportKey(k: Key, as: "pdf" | "word" | "text") {
  const name = `${slug(k.title)}-answer-key`;
  if (as === "text") return save(`${name}.txt`, new Blob([text(k)], { type: "text/plain;charset=utf-8" }));
  if (as === "word") return save(`${name}.docx`, await docx(k));
  return pdf(k, name);
}
