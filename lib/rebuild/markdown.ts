// Markdown from the paper readers (Marker, MinerU, Surya) → the lines the rules reader (parse.ts) takes.
// Page breaks are Marker's "--paginate_output" markers ("{3}" then a row of dashes); tables become one line per row;
// headings, bold, images and HTML are dropped to plain text.
import type { Line } from "./extract";

const PAGE = /^\{(\d+)\}-{10,}\s*$/;
export function mdLines(md: string): { lines: Line[]; pages: number } {
  const lines: Line[] = []; let page = 1, pages = 1;
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    const pm = raw.match(PAGE); if (pm) { page = Number(pm[1]) + 1; pages = Math.max(pages, page); continue; }
    let t = raw.trim(); if (!t || /^\|?\s*:?-{3,}/.test(t)) continue; // blank, table rule
    const h = t.match(/^(#{1,6})\s+/); const size = h ? 20 - h[1].length * 2 : 12;
    t = t.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+(?=\S)/, "").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/<[^>]+>/g, " ")
      .replace(/\*\*|__/g, "").replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|$)/g, "$1$2").replace(/\\([\\`*_{}[\]()#+\-.!|])/g, "$1");
    if (t.startsWith("|")) t = t.split("|").map((c) => c.trim()).filter(Boolean).join("  ");
    // math the readers write as LaTeX ("$$1 0 \times 1 = 1 0$$") back to what was printed ("10×1=10")
    t = t.replace(/\$\$?([^$]+)\$?\$/g, (_m, x: string) => x.replace(/\\times/g, "×").replace(/\\div/g, "÷").replace(/\\(?:left|right|,|;|!)/g, "").replace(/(\d)\s+(?=\d)/g, "$1").replace(/\s*([×÷=+])\s*/g, "$1").trim());
    // decoration the page had (rows of stars, bullets): not text
    if (/^[\s*•●■◆·.\-–—_]+$/.test(t)) continue;
    t = t.replace(/\s+/g, " ").trim(); if (t) lines.push({ text: t, page, size });
  }
  return { lines, pages };
}
