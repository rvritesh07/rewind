// Combined PDFs, the parts that need no server: where a new paper starts (lib/crawler/bundle.ts uses it).

/** How strongly the top of a page looks like the first page of a question paper. */
export function startScore(text: string) {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const top = lines.slice(0, 18).join("\n"), first = lines.slice(0, 7).join("\n");
  let s = 0;
  if (/\b(full|max(imum)?|total)\.?\s*marks?\b|\bmax(imum)?\.?\s*[:\-–]\s*\d{2,3}\s*marks?\b|\bf\.\s?m\.|\bm\.\s?m\.|पूर्णांक|पूर्णाङ्क|अधिकतम\s*अंक/i.test(top)) s += 3;
  if (/\btime\s*(allowed|allotted)?\s*[:\-–]?\s*(\d|(one|two|three|four)\s+hours?)|\bduration\b|\b\d\s*(hours?|hrs?)\b|समय\s*[:\-–]?\s*\d/i.test(top)) s += 2;
  if (/\b(university|vishwavidyalaya|board of|council|commission|examination board)\b|विश्वविद्यालय|परिषद|बोर्ड/i.test(first)) s += 2;
  if (/\b(exam(ination)?|test)\b[^\n]{0,40}\b(19|20)\d{2}\b|\b(19|20)\d{2}\b[^\n]{0,25}\bexam/i.test(top)) s += 1;
  if (/\bsem(ester)?\b|\bsem[\s\-.]*[ivx\d]+\b|सेमेस्टर/i.test(top)) s += 1;
  if (/\b(paper|course|subject)\s*(code|no\.?|[:\-–])|\b(cc|ge|dse|sec|aecc|mj|mn|mdc|core)\s*[-–]?\s*[ivx\d]+\b/i.test(top)) s += 1;
  if (/\b(answer|attempt)\s+(any|all)\b|\binstructions?\b|candidates are required|figures in the (right[- ]hand )?margin/i.test(top)) s += 1;
  if (/^(q\.?\s*)?1\s*[.)]|^(group|section|part)\s*[-–:]?\s*(a|i|1)\b|खण्ड|खंड\s*[-–]?\s*(क|अ)/im.test(top)) s += 1;
  return s;
}

const ONLY_BRANCH = /^(computer|civil|electrical|electronics|mechanical|information)\b[a-z &]*\b(engineering|technology)$/i;
/**
 * The header RTU Kota prints on every paper, from free text recognition (tesseract), so no AI is paid for it:
 *   "Total No. of Pages: 4 · 3E1137 · B. Tech. III-Sem. (Main/Back) Exam., Dec. 2019 · 3CS3-04 Digital Electronics · Time: 3 Hours"
 * → the header; false: the paper goes on; null: can't tell, ask the AI.
 */
export function rtuHead(text: string): { new_paper: true; subject: string; paper_code: string; exam: string; exam_code: string; year: number | null; pages?: number } | false | null {
  const lines = text.replace(/\b(Sem\b[^\n]*)\n+\s*(?=\W{0,3}\w{0,3}\s?Exam)/gi, "$1 ").split(/\n/).map((l) => l.replace(/\s+/g, " ").replace(/\b([1IlL2])F\s?Y?\s?(\d)(?=\s?[-–—])/, (_m, y: string, n: string) => `${y === "2" ? 2 : 1}FY${n}`).trim()).filter((l) => /[A-Za-z0-9]{2}/.test(l));
  const end = lines.findIndex((l) => /^\W*Time\s*[:;.\-]?\s*\d|\b(Max(imum)?|Total)\.?\s*Marks\b|^\W{0,2}\w?nstructions to Cand/i.test(l));
  const exam = lines.findIndex((l) => /[S5]em(ester)?\b.*\bExam|\b(B\W{0,3}Tech|M\W{0,3}B\W{0,3}A)\b.*(\bExam|20\d\d)/i.test(l));
  if (end < 0 && exam < 0 && !/Rol[l!]\s*N|Total\s*(No|Print|Pages)/i.test(lines.slice(0, 6).join(" "))) return lines.length < 2 || lines.join("").length > 60 ? false : null; // an empty back of a sheet goes with its paper
  if (exam < 0 || exam > end) return null;
  const between = lines.slice(exam + 1, end), CODE = /(?:^|[^A-Za-z0-9])((?:(?:[1-8]\s?[A-Z1][A-Z0-9]{1,4}|[TSGJ]\s?(?:CS|CE|CP|[I1]T|E[CEIX1]|ME|A[EI]D?)[A-Z0-9]{0,2})(?:\s?\d)?(?:\s?[-–—.]\s?\d{1,3}(?:\.\d)?)?(?:\s?[ABC]\b)?|M\s?[-–—~]\s?\d{3}(?:\s?A\b)?|[1-4]\d\d(?:\s?A\b)?)(?:\s?\((?:[O0Q]|Old)\))?)(?:\s*[&\/]\s*\d?[A-Z][A-Z0-9.\-]{1,7}(?:\s?\([O0]\))?)*\s*[:.,;\/|)\-–—]*\s*(?:\((?:Compulsory|Elective|Major|Minor)[^)]*\)\s*)?((?:[A-Z][A-Za-z]|E\s?-).*)$/;
  // the title stands after its code ("3CS2-01", "7CS1A", "M-310", "M - 104 A", "104"); older papers print it alone, last before
  // "Common for …" and the branches
  let at = between.findIndex((l) => CODE.test(l) && !ONLY_BRANCH.test(CODE.exec(l)![2])); const code = at >= 0 ? CODE.exec(between[at])![1] : "";
  const BRANCH = /\b(common|branch|pages?\b|roll n|total|engg|tech\b|old|scheme|back|main|till|major|minor|compulsory|elective)|\b(computer|civil|electrical|electronics|mechanical|communication|science|intelligence|automobile|aeronautical|agricultural|information|chemical|mining)\b.*\b(engineering|science|technology)\b|^[^a-z]*$|^\W*[1-8][EMN]?\s?\d{3,4}\b/i;
  if (at < 0) for (let i = between.length - 1; i >= 0 && at < 0; i--) if (!BRANCH.test(between[i]) && /[A-Z][a-z]{3}/.test(between[i])) at = i;
  if (at < 0) return null;
  let title = code ? CODE.exec(between[at])![2] : between[at]; const next = between[at + 1] || "";
  if (next && !/^\W*(common|major|minor|compulsory|elective|main|back|old|new|all branch)/i.test(next) && next.length < 60 && (/(&|\b(and|of|for|in|to|with|the)|[-–,])\s*$/i.test(title) || /^\(?[A-Z][a-z]{3,}[A-Za-z &()\-]*$/.test(next))) title += ` ${next}`;
  title = (code ? title : title.replace(/^\W*[A-Z]?[a-z]{0,2}\W+(?=[A-Z][a-z]{3})/, "")).replace(/^\W+|^.{0,3}[|@)\]}]\s*|^(elective|major|minor)\W*(I+\b)?\W*/gi, "").replace(/\s*\(\s*(compulsory|major|minor|elective|common)[^)]*\)?/gi, "").replace(/\s*[|\[\]_~=*{}]+.*$/, "")
    .replace(/\s*[(,]?\s*\b(comm[oe]n (with|for)\b.*|(EC|EE|EI|EIC|CS|ME|CE|IT|AE)( ?, ?[A-Z]{2,3})+\)?|\(?E[lLI1]\W{0,3}[I1l]+[D)]*)$/, "").replace(/\s+[a-z]$/, "")
    .replace(/\s*[-–—]\s*([IVX]+)$/, " $1").replace(/\s*[-–—]\s*[1l!]$/, " I").replace(/\s*[-–—]\s*(I[TlL1!]|IE|If|ll|li|l1|11|2)$/, " II").replace(/\s*[-–—]\s*(Ill|IIT|Il[Il]|I1I|111|3)$/, " III").replace(/^\((.*)\)?$/, "$1").replace(/^([^(]*)\)$/, "$1").replace(/[\s.,:;\-–—\/]+$/, "").trim();
  if (!/^[A-Z][A-Za-z]*[ \-&A-Za-z]/.test(title) || !/[A-Za-z]{3}/.test(title) || /[^A-Za-z0-9 &,.()\/'’+\-–—:]/.test(title) || ONLY_BRANCH.test(title) || /\s[-–—]\s*\S{1,3}$/.test(title) || /\b(\w*[A-Z]\d|\d[A-Z])|\b(marks|hours|paper code|common)\b/i.test(title)) return null;
  const when = lines[exam], sat = /Exam\D{0,40}(20\d\d)(?!\s?[-–]\s?\d\d\b)/i.exec(when), y = /(20\d\d)\s?[-–]\s?(\d\d)\b/.exec(when);
  return { new_paper: true, subject: title.slice(0, 120), paper_code: code.replace(/\s+/g, "").replace(/[–—~]/g, "-"), exam: when.slice(0, 120),
    exam_code: /\b[1-8][EMN]\s?\d{3,4}\b/.exec(lines.slice(0, end).join(" "))?.[0].replace(/\s/, "") || "", year: sat ? Number(sat[1]) : y ? Number(`20${y[2]}`) : Number(/\b20\d\d\b/.exec(when)?.[0]) || null,
    pages: Number(/Total\s*(?:No|Printed)[^:]{0,12}Pages?\s*[:.\-=]*\s*[\[|({]*\s*0?([2-5])\b/i.exec(lines.join(" "))?.[1]) || undefined };
}

/** Real words in recognised text: under 4 the page is empty, or scanned sideways. */
export const words = (t: string) => (t.match(/\b[A-Za-z][a-z]{3,}\b/g) || []).length;

/** Fewer pages than its header prints: a page wasn't scanned. (From 2023 RTU counts the booklet's empty 4th page.) */
export const pageMissing = (h: { pages?: number; year?: number | null }, has: number) => !!h.pages && has < h.pages && !(h.pages === 4 && has === 3 && (h.year || 0) >= 2023);
