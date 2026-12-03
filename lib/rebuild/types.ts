// A rebuilt ("retyped") paper: only the question paper itself — header facts, instructions, sections, questions.
// A figure cut out of the original page: src is its image; page/box say where the AI found it (box = [ymin, xmin, ymax, xmax], 0–1000).
export type Figure = { src?: string; w?: number; h?: number; caption?: string; page?: number; box?: number[] };
export type ScanPage = { src: string; w: number; h: number; kb?: number }; // a cleaned page of the original
export type Part = { n: string; text: string; marks?: number; options?: string[]; figures?: Figure[] }; // (i), (ii)… inside a question
export type Question = {
  n: string;                 // "1", "12", "Q3"
  text: string;              // may contain line breaks
  marks?: number;
  marksText?: string;        // as printed, e.g. "2×10=20"
  options?: string[];        // MCQ options, in order (a)(b)(c)(d)
  parts?: Part[];            // sub-questions (i)(ii)… each may have its own options
  alt?: { text: string; marks?: number; options?: string[]; parts?: Part[]; figures?: Figure[] }; // the "OR" alternative
  figure?: boolean;          // the original has a diagram here
  figures?: Figure[];        // the diagram(s), cut from the original page
};
export type Section = { title?: string; note?: string; marks?: number; marksText?: string; questions: Question[] };
export type PaperMeta = { board?: string; university?: string; course?: string; semester?: string; subject?: string; paperCode?: string; year?: number; examName?: string };
export type PaperContent = {
  v: 1;
  title?: string;            // e.g. "Physics (Theory)"
  code?: string;             // paper / set code if printed
  time?: string;             // "3 Hours"
  maxMarks?: number;
  instructions: string[];
  sections: Section[];
  lang?: "en" | "hi" | "bi";
  pages?: number;
  by?: "ai" | "rules";       // how it was read
  reader?: "marker" | "mineru" | "surya" | "cloudflare"; // which text reader the rules worked from (scripts/read-papers.ts)
  untyped?: boolean;         // read for the question search only; the paper page still shows the PDF
  meta?: PaperMeta;          // what the paper says about itself (AI reading)
  source?: { name: string; url: string }; // where a crawled paper came from (credited on the paper page)
  figLog?: string;           // what happened while cutting out figures (for the admin / debugging)
  figuresUnconfirmed?: number; // diagrams the AI saw but no drawing on the page confirmed — needs a person
  scan?: ScanPage[];         // "Original (clean scan)": only for papers with figures
  show?: "original" | "retype"; // which goes in front on the paper page (scripts/originals.ts): the original when it has no other site's mark
  marks?: string[];          // other websites' marks found on the original (then it isn't shown)
  quality?: { questions: number; marksTotal: number; marksMatch: boolean | null; garbled: boolean; figures: number; score: number; notes: string[] };
};
