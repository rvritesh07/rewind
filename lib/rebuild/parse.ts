// Lines → structured question paper. Keeps only the paper itself: drops site branding, URLs,
// page furniture and anything repeated on most pages (watermark text, running headers).
import type { Line } from "./extract";
import type { Part, PaperContent, Question, Section } from "./types";
import { joinLine, splitOptions } from "./options";

const SECTION_RE = /^(?:SECTION|PART|खण्ड|खंड|भाग)\s*[-–:.]?\s*([A-Z]|[IVX]{1,4}|[अ-ह]|\d)\b\s*[-–:.]?\s*(.*)$/i;
const Q_RE = /^(?:Q(?:ue(?:stion)?)?\.?\s*(?:No\.?\s*)?|प्रश्न\s*)?(\d{1,3})\s*[.)।:]\s*(.*)$/i;
const OR_RE = /^(?:OR|अथवा|Or)$/;
const INSTR_RE = /^(?:general\s+instructions?|instructions?|सामान्य\s+निर्देश|निर्देश)\s*[:\-–]?\s*$/i;
const TIME_RE = /(?:time\s*(?:allowed)?|समय)\s*[:\-–]?\s*([0-9½¼¾.]+\s*(?:hours?|hrs?\.?|minutes?|mins?\.?|घंटे|घण्टे|मिनट)(?:\s*\d+\s*(?:minutes?|mins?))?)/i;
const MAX_RE = /(?:max(?:imum)?\.?\s*marks?|पूर्णांक|अधिकतम\s*अंक|full\s*marks)\s*[:\-–]?\s*(\d{1,3})/i;
const MARKS_TAIL_RE = /\s*(?:\[(\d{1,2})\]|\((\d{1,2})\s*(?:marks?|अंक)?\)|(\d{1,2})\s*(?:marks?|अंक))\s*$/i;
const PART_RE = /^\(?((?:x|ix|iv|v?i{1,3}|v|xi{1,2})|\?)\)\s*(.*)$/i;
const MARKS_X_RE = /\s*(\d{1,2})\s*[×xX*%]{1,2}\s*(\d{1,2})\s*=\s*(\d{1,3})\s*$/;
// Page furniture printed on every page of board/university papers: "S241/8/8   (3)   (Turn over)", "Contd.", "(P-500)".
const FURN_HINT = /\b[A-Z]{0,2}\d{2,5}\s*\/\s*\d{1,3}\s*\/\s*\d{1,3}\b|\(?\s*turn\s*over\s*\)?|\bcontd\.?|\(\s*P\s*-\s*\d+\s*\)|\bP\.?\s*T\.?\s*O\.?\b/i;
const FURN_STRIP = /\b[A-Z]{0,2}\d{2,5}\s*\/\s*\d{1,3}\s*\/\s*\d{1,3}\b|\(?\s*turn\s*over\s*\)?|\bcontd\.?|\(\s*P\s*-\s*\d+\s*\)|\bP\.?\s*T\.?\s*O\.?\b|\(\s*\d{1,2}\s*\)/gi;
const NOISE_RE = /(^|\s)[|~©®¦«»_•·]+(?=\s|$)/g;
const JUNK_RE = /(https?:\/\/|www\.|\.com\b|\.in\b|\.org\b|downloaded\s+from|visit\s+us|join\s+(our|us)|telegram|whatsapp|youtube|follow\s+us|for\s+more\s+(papers|updates)|^page\s*\d+(\s*of\s*\d+)?$|^p\.?\s*t\.?\s*o\.?$|^-?\s*\d{1,2}\s*-?$|^\[?\s*turn over\s*\]?$|^\(\s*\d{1,2}\s*\)$|^contd\.?$)/i;

// Common Tesseract misreads of printed labels on scanned papers: "©"/"(0"/"(¢" for (c), "(व)" for (d), "@" for (i).
function fixOcr(t: string) {
  t = t.replace(/(^|\s)(?:\(\s*[¢©]\s*c?\s*\)|©\s*\)|\(\s*¢)(?=\s)/g, "$1(c)").replace(/(^|\s)(?:oo|oe|[|•]+)(?=\s|$)/g, " ").replace(/^\(\s*\)\s+/, "(?) ").trim();
  return t.replace(/^[\s.\-–·:,;'"]+(?=\(|@|©)/, "").replace(/^(?:oe|ae|ce)\s+(?=\()/i, "")
    .replace(/^@\s+/, "(i) ").replace(/^(?:©|\(\s*[0¢oe©]\s*\)?)\s+/, "(c) ").replace(/^\(\s*(?:व|ड|cl)\s*\)?\s+/, "(d) ");
}

// Legacy Hindi fonts (Kruti Dev etc.) extract as Latin mojibake. Spot it so the paper goes to OCR instead.
function looksGarbled(s: string) {
  const odd = (s.match(/[¼½¾ÿ÷×Ö§¥Þßçèéêëìíîïñòóôõö]/g) || []).length;
  return s.length > 200 && odd / s.length > 0.03;
}

export function parsePaper(input: Line[], pages: number): PaperContent {
  // 1) Drop lines that repeat on most pages (watermarks, site headers/footers) and obvious junk.
  const count = new Map<string, Set<number>>();
  for (const l of input) { const k = l.text.toLowerCase(); if (!count.has(k)) count.set(k, new Set()); count.get(k)!.add(l.page); }
  const repeated = (t: string) => pages >= 3 && (count.get(t.toLowerCase())?.size || 0) >= Math.ceil(pages * 0.6) && !SECTION_RE.test(t) && !OR_RE.test(t);
  const URL_RE = /\s*(?:https?:\/\/\S+|www\.\S+|\b[\w-]+\.(?:com|in|org|net)\b\S*)\s*/gi;
  // OCR sometimes runs the next sub-question onto an option line: "(d) DBMS + (iv) Which of the following…" → two lines.
  const split = input.flatMap((l) => l.text.split(/\s+(?:[+|•·]+\s*|o[oe]\s+)?(?=\((?:ii|iii|iv|v|vi|vii|viii|ix|x)\)\s)/).map((t, i) => (i ? { text: t, page: l.page, size: l.size } : { ...l, text: t })));
  const lines = split
    .map((l) => { let t = fixOcr(l.text).replace(NOISE_RE, " "); if (FURN_HINT.test(t)) { t = t.replace(FURN_STRIP, " "); if (/^[\s()\[\]\d.,:-]*$/.test(t)) t = ""; } return { ...l, text: t.replace(/\s+/g, " ").trim() }; })
    .filter((l) => l.text && !repeated(l.text))
    .map((l) => (JUNK_RE.test(l.text) && (Q_RE.test(l.text) || splitOptions(l.text, 0) !== null) ? { ...l, text: l.text.replace(URL_RE, " ").trim() } : l))
    .filter((l) => l.text && !JUNK_RE.test(l.text));
  const all = lines.map((l) => l.text).join("\n");

  const out: PaperContent = { v: 1, instructions: [], sections: [], pages };
  out.time = all.match(TIME_RE)?.[1]?.replace(/\s+/g, " ").trim();
  const mm = all.match(MAX_RE); if (mm) out.maxMarks = Number(mm[1]);
  const deva = (all.match(/[ऀ-ॿ]/g) || []).length, latin = (all.match(/[A-Za-z]/g) || []).length;
  out.lang = deva > latin * 0.5 ? (latin > deva * 0.3 ? "bi" : "hi") : "en";

  if (out.lang === "en") for (const l of lines) if ((l.text.match(/[\u0900-\u097F]/g) || []).length < (l.text.match(/[A-Za-z]/g) || []).length * 0.4) l.text = l.text.replace(/(^|\s)\S*[\u0900-\u097F\u0964]\S*/g, " ").replace(/\s+/g, " ").trim(); // OCR crumbs
  // 2) Walk the lines.
  let mode: "head" | "instr" | "body" = "head";
  let sec: Section = { questions: [] };
  let q: Question | null = null; let target: { text: string; marks?: number; options?: string[] } | null = null;
  let pendingOr = false; let instrBuf = ""; const head: string[] = [];
  const flushInstr = () => { const t = instrBuf.trim(); if (t) out.instructions.push(t); instrBuf = ""; };
  const pushSection = () => { if (sec.questions.length || sec.title) out.sections.push(sec); };
  const clean = (o?: string[]) => (o ? o.map((x) => x.trim()).filter(Boolean) : o);
  const closeQ = () => { if (q) { q.options = clean(q.options); if (q.options && !q.options.length) delete q.options; q.parts?.forEach((p) => { p.options = clean(p.options); if (p.options && !p.options.length) delete p.options; }); sec.questions.push(q); } q = null; target = null; };
  const takeMarks = (l: Line, t: { marks?: number }, text: string) => {
    let s = text; const x = s.match(MARKS_X_RE);
    if (x) { (t as { marks?: number; marksText?: string }).marks = Number(x[3]); (t as { marksText?: string }).marksText = `${x[1]}×${x[2]}=${x[3]}`; s = s.replace(MARKS_X_RE, ""); }
    const m = s.match(MARKS_TAIL_RE);
    if (m) { t.marks = Number(m[1] || m[2] || m[3]); s = s.replace(MARKS_TAIL_RE, ""); }
    if (l.rightNum !== undefined && t.marks === undefined) t.marks = l.rightNum;
    return s.trim();
  };

  for (const l of lines) {
    const text = l.text.trim();
    if (INSTR_RE.test(text)) { mode = "instr"; continue; }
    const sm = text.match(SECTION_RE);
    if (sm && text.length < 120) {
      if (mode === "instr") flushInstr();
      closeQ(); pushSection(); mode = "body"; pendingOr = false;
      const kw = (text.match(/^(?:section|part|खण्ड|खंड|भाग)/i) || [""])[0]; sec = { title: `${/^[A-Za-z]/.test(kw) ? kw[0].toUpperCase() + kw.slice(1).toLowerCase() : kw} ${sm[1].toUpperCase()}`, note: sm[2]?.trim() || undefined, questions: [] }; continue;
    }
    if (mode === "head") {
      if (Q_RE.test(text) && !TIME_RE.test(text) && !MAX_RE.test(text)) mode = "body";
      else { head.push(text); continue; }
    }
    if (mode === "instr") {
      // Instructions end where the actual questions start: numbering restarts at 1 after we already saw items,
      // or a line that is clearly a question (ends with ? or has marks).
      const qm = text.match(Q_RE);
      if (qm && qm[1] === "1" && out.instructions.length + (instrBuf ? 1 : 0) >= 2 && (MARKS_TAIL_RE.test(text) || l.rightNum !== undefined || /\?\s*$/.test(text))) { flushInstr(); mode = "body"; }
      else {
        if (/^\(?([ivx]{1,5}|\d{1,2}|[a-h])[.)]\s+/i.test(text)) { flushInstr(); instrBuf = text.replace(/^\(?([ivx]{1,5}|\d{1,2}|[a-h])[.)]\s+/i, ""); }
        else instrBuf += (instrBuf ? " " : "") + text;
        continue;
      }
    }
    // body
    if (OR_RE.test(text)) { pendingOr = true; continue; }
    const qm = text.match(Q_RE);
    if (qm && !pendingOr) {
      closeQ(); q = { n: qm[1], text: "" }; target = q;
      const rest = takeMarks(l, q, qm[2]);
      const sp = splitOptions(rest, 0);
      if (sp && (sp.options.length >= 2 || !sp.before)) { q.text = sp.before; q.options = sp.options; } else q.text = rest;
      continue;
    }
    if (pendingOr && q) {
      q.alt = { text: "" }; target = q.alt; pendingOr = false;
      const body = qm ? qm[2] : text; const rest = takeMarks(l, q.alt, body);
      const sp = splitOptions(rest, 0);
      if (sp && (sp.options.length >= 2 || !sp.before)) { q.alt.text = sp.before; q.alt.options = sp.options; } else q.alt.text = rest;
      continue;
    }
    if (!target) { if (sec.title) { const x = text.match(MARKS_X_RE); if (x) { sec.marks = Number(x[3]); sec.marksText = `${x[1]}×${x[2]}=${x[3]}`; } const t2 = text.replace(MARKS_X_RE, "").replace(/^[\s.:|,]+|[\s|]+$/g, "").trim(); if (t2) sec.note = sec.note ? `${sec.note} ${t2}` : t2; } continue; }
    // (i), (ii)… inside a question → sub-questions, each with its own options
    const pm = q && !pendingOr ? text.match(PART_RE) : null;
    if (pm && q && (q.parts?.length || pm[1].toLowerCase() === "i" || pm[1] === "?")) {
      const part: Part = { n: pm[1].toLowerCase(), text: "" }; (q.parts = q.parts || []).push(part); target = part;
      const rest = takeMarks(l, part, pm[2]); const sp = splitOptions(rest, 0);
      if (sp && (sp.options.length >= 2 || !sp.before)) { part.text = sp.before; part.options = sp.options; } else part.text = rest;
      continue;
    }
    const sp = splitOptions(text, target.options?.length || 0);
    if (sp && (target.options?.length || !sp.before || sp.options.length >= 2)) {
      if (sp.before) { const o = target.options; if (o?.length) o[o.length - 1] = `${o[o.length - 1]} ${sp.before}`; else target.text = joinLine(target.text, sp.before); }
      const opts = sp.options.slice(); const last = opts.length - 1; let used = false;
      // a short answer at the far right ("(d) 8") is read as the marks column — give it back to the option
      if (l.rightNum !== undefined && !opts[last]) { opts[last] = String(l.rightNum); used = true; }
      const m = opts[last].match(MARKS_TAIL_RE);
      if (m && opts[last].replace(MARKS_TAIL_RE, "").trim()) { if (target.marks === undefined) target.marks = Number(m[1] || m[2] || m[3]); opts[last] = opts[last].replace(MARKS_TAIL_RE, "").trim(); }
      if (!used && l.rightNum !== undefined && target.marks === undefined) target.marks = l.rightNum;
      (target.options = target.options || []).push(...opts);
      continue;
    }
    if (target.options?.length) { const o = target.options; o[o.length - 1] = `${o[o.length - 1]} ${takeMarks(l, target, text)}`.trim(); continue; }
    target.text = joinLine(target.text, takeMarks(l, target, text));
  }
  closeQ(); pushSection(); if (mode === "instr") flushInstr();
  // tidy OCR edges and fix one-off misread question numbers ("9" between 1 and 3 is 2)
  const en = out.lang === "en";
  const edge = (t: string) => {
    let x = t.replace(/^[\s.‘’'"`,\-–]+/, "");
    if (en && (x.match(/[A-Za-z]/g) || []).length > 3 * (x.match(/[\u0900-\u097F]/g) || []).length) x = x.replace(/(?:\s+(?:[A-Za-z]|\d{1,2}))*\s+\S*[\u0900-\u097F]\S*\s*$/, ""); // "… sensitive. J 2 निााणा"
    return x.replace(/(\s+[^\sA-Za-z0-9\u0900-\u097F?:]{1,3})+$/, "").replace(/(\s+[.\-–_]+)+$/, "").replace(/\s+(SEAS|J|j)$/, "").trim();
  };
  const opt = (t: string) => edge(t).replace(/\s*[:;,]$/, "");
  for (const s of out.sections) for (const x of s.questions) { x.text = edge(x.text); if (x.options) x.options = x.options.map(opt); x.parts?.forEach((p) => { p.text = edge(p.text); if (p.options) p.options = p.options.map(opt); }); }
  const flat = out.sections.flatMap((s) => s.questions);
  for (let i = 1; i < flat.length - 1; i++) { const a = Number(flat[i - 1].n), b = Number(flat[i].n), c = Number(flat[i + 1].n); if (!isNaN(a) && c === a + 2 && b !== a + 1) flat[i].n = String(a + 1); }
  const ROM = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv"];
  for (const s of out.sections) for (const x of s.questions) x.parts?.forEach((p, i) => { p.n = ROM[i] || String(i + 1); }); // OCR often misreads (iii) as (ii)
  const FIG_RE = /\b(fig(?:ure)?\.?\s*\d|diagram (?:shown|given|below|above)|in the (?:figure|diagram)|given (?:figure|graph)|चित्र)/i;
  for (const s of out.sections) for (const x of s.questions) if (FIG_RE.test(x.text) || (x.alt && FIG_RE.test(x.alt.text))) x.figure = true;

  // Title from the header lines: the subject-like line nearest the top that isn't time/marks/code.
  const cand = head.filter((h) => !TIME_RE.test(h) && !MAX_RE.test(h) && !/^(series|set|code|roll|q\.?p\.?|paper\s*code)/i.test(h) && h.length < 80);
  if (!out.instructions.length) {
    let inc = false;
    for (const h of head) {
      const t = h.replace(/^[|.:\s]+|[|\s]+$/g, "");
      const take = (t.length > 25 && /\b(candidates?|answer|questions?|figures|marks|attempt|write|all)\b/i.test(t) && /[a-z]{3}/.test(t) && !TIME_RE.test(t) && !MAX_RE.test(t));
      if (inc && /^[a-z]/.test(t)) out.instructions[out.instructions.length - 1] += ` ${t}`;
      else if (take) out.instructions.push(t);
      inc = take || (inc && /^[a-z]/.test(t));
    }
  }
  const c0 = cand.map((h) => h.replace(/^[|.:\s]+|[|\s]+$/g, "")).filter((h) => h && !/^(19|20)\d{2}\.?$/.test(h) && !/candidates|answer|figures|marks|instruction/i.test(h));
  // a title broken over two lines ("BCA(Sem-VI)-Data" / "Mining (603) DSE-03") is joined back
  if (c0.length >= 2 && c0[0].length < 45 && c0[1].length < 45 && (/[-–(]\s*\w*$/.test(c0[0]) || (c0[0].match(/\(/g) || []).length > (c0[0].match(/\)/g) || []).length)) c0.splice(0, 2, `${c0[0]} ${c0[1]}`);
  out.title = c0.find((h) => /\(.*\)|theory|paper|subject|विषय/i.test(h)) || c0[0] || cand[cand.length - 1];
  out.code = head.join(" ").match(/(?:Q\.?P\.?\s*Code|Code\s*No\.?|Paper\s*Code)\s*[:\-–]?\s*([A-Z0-9\/\-]{2,15})/i)?.[1];

  scoreContent(out, looksGarbled(all));
  return out;
}

// Quality score — decides auto-publish vs Inbox. Used for both rule-based and AI readings.
export function scoreContent(out: PaperContent, garbled = false) {
  const qs = out.sections.flatMap((s) => s.questions);
  const marksTotal = out.sections.reduce((a, s) => a + (s.marks ?? s.questions.reduce((b, x) => b + (x.marks || 0), 0)), 0);
  const notes: string[] = [];
  if (!qs.length) notes.push("no questions found");
  if (garbled) notes.push("legacy Hindi font — needs OCR");
  const nums = qs.map((x) => Number(x.n)).filter((n) => !isNaN(n));
  const gaps = nums.filter((n, i) => i > 0 && n !== nums[i - 1] + 1 && n !== 1).length;
  if (gaps) notes.push(`${gaps} jump(s) in question numbering`);
  const figures = qs.filter((x) => x.figure).length;
  const noImage = qs.filter((x) => x.figure && !(x.figures || []).some((f) => f.src)).length; // a paper missing its diagrams isn't complete
  if (noImage) notes.push(`${noImage} figure(s) missing — check against the original`);
  if (out.figuresUnconfirmed) notes.push(`${out.figuresUnconfirmed} figure(s) unconfirmed — check the diagrams`);
  // OR alternatives and "answer any N" sections mean totals rarely match exactly; within 15% counts.
  // a paper that prints its maximum but where no marks were read at all was not read as questions (its instructions were)
  const marksMatch = out.maxMarks ? (marksTotal ? Math.abs(marksTotal - out.maxMarks) / out.maxMarks <= 0.15 : qs.length ? false : null) : null;
  if (marksMatch === false) notes.push(`marks add up to ${marksTotal}, paper says ${out.maxMarks}`);
  const items = qs.reduce((a, x) => a + Math.max(1, x.parts?.length || 0), 0);
  let score = 0;
  if (items >= 5) score += 40; else if (items) score += 15;
  if (!gaps) score += 20;
  if (marksMatch !== false) score += marksMatch ? 20 : 10;
  if (out.time || out.maxMarks) score += 10;
  if (!garbled) score += 10; else score = Math.min(score, 30);
  if (noImage || out.figuresUnconfirmed) score = Math.min(score, 60); // goes to the Inbox instead of publishing
  // well under the printed maximum: questions or their marks are missing — a person checks it before it goes live
  if (marksMatch === false && marksTotal < (out.maxMarks || 0) * 0.6) score = Math.min(score, 65);
  out.quality = { questions: qs.length, marksTotal, marksMatch, garbled, figures, score, notes };
  return out.quality;
}
