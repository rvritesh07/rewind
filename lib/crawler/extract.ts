import * as cheerio from "cheerio";
import type { Link, Source } from "./types";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const HEADINGS = "h1,h2,h3,h4,h5,h6,caption,legend,.title,.heading";
const SIZE = /\(?\s*\d+(?:\.\d+)?\s*(?:kb|mb|gb)\s*\)?/gi; // "(24.76 MB)" next to a link

type Src = Pick<Source, "link_pattern" | "follow_pattern" | "exclude_pattern" | "rewrite_from" | "rewrite_to" | "row_selector" | "label_selector" | "heading_selector" | "include_pattern">;

// Text of an element with a space between its parts ("<div>23</div><div>Oct 2026</div>" → "23 Oct 2026").
function spacedText($: cheerio.CheerioAPI, el: cheerio.Cheerio<any>) {
  const parts: string[] = [];
  el.each((_, n) => { $(n).find("*").addBack().contents().each((__, c) => { if (c.type === "text") parts.push((c as unknown as { data: string }).data); }); });
  return clean(parts.join(" ").replace(SIZE, " "));
}

// Read one listing page: every paper link with its own text, its table row and the nearest heading above it.
// rewrite_from / rewrite_to: when a site links to a page per paper (".../x.html") whose PDF sits at a predictable address (".../x.pdf").
// row_selector / label_selector / heading_selector: for pages where a link is only an icon and its name sits beside it.
//   The row is the link's nearest ancestor matching row_selector; inside it, label_selector gives the paper's name ("&" = the row
//   itself) and heading_selector the exam it belongs to. When a row holds several links and label_selector finds the same number
//   of names, they are paired in order (a "Title" column next to a "Download" column).
// include_pattern: only links whose name, row, heading or address match are recorded (to take just the exams that are set up).
export function extractLinks(html: string, pageUrl: string, src: Src) {
  const $ = cheerio.load(html);
  const linkRe = new RegExp(src.link_pattern, "i");
  const followRe = src.follow_pattern ? new RegExp(src.follow_pattern, "i") : null;
  const skipRe = src.exclude_pattern ? new RegExp(src.exclude_pattern, "i") : null;
  const keepRe = src.include_pattern ? new RegExp(src.include_pattern, "i") : null;
  const rwRe = src.rewrite_from ? new RegExp(src.rewrite_from, "i") : null;
  const base = new URL(pageUrl);
  const links: Link[] = []; const pages = new Set<string>(); const seen = new Set<string>();
  const absOf = (href: string) => {
    let abs: URL; try { abs = new URL(href, base); } catch { return null; }
    if (!/^https?:$/.test(abs.protocol)) return null;
    abs.hash = "";
    if (rwRe && rwRe.test(abs.toString())) { try { abs = new URL(abs.toString().replace(rwRe, src.rewrite_to || "")); } catch { return null; } }
    return abs;
  };
  const isPaper = (abs: URL) => linkRe.test(abs.pathname + abs.search);
  let heading = "";
  $("body *").each((_, el) => {
    const $el = $(el);
    if ($el.is(HEADINGS)) { const t = clean($el.text()); if (t && t.length < 160) heading = t; return; }
    if (!$el.is("a[href]")) return;
    const href = ($el.attr("href") || "").trim();
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) return;
    const abs = absOf(href); if (!abs) return;
    const url = abs.toString();
    if (isPaper(abs)) {
      if (seen.has(url)) return; seen.add(url);
      let linkText = clean($el.text()); let rowText: string; let head = heading;
      if (src.row_selector) {
        const row = $el.closest(src.row_selector);
        if (row.length) {
          // the paper links in this row, each address once, in page order
          const rowUrls: string[] = [];
          row.find("a[href]").each((__, a) => { const u = absOf(($(a).attr("href") || "").trim()); if (u && isPaper(u) && !rowUrls.includes(u.toString())) rowUrls.push(u.toString()); });
          const idx = Math.max(0, rowUrls.indexOf(url));
          if (src.label_selector) {
            const labels = src.label_selector === "&" ? row : row.find(src.label_selector);
            const pick = labels.length === rowUrls.length ? labels.eq(idx) : labels.length === 1 ? labels.eq(0) : null;
            const t = pick ? spacedText($, pick) : "";
            linkText = t || clean(linkText.replace(SIZE, " ")); // a link that is only "(91.5 KB)" has no name: left empty, it goes to the Inbox
          }
          if (src.heading_selector) { const h = row.find(src.heading_selector).toArray().map((e) => spacedText($, $(e))).filter(Boolean).join(" · "); if (h) head = h; } // "a, b": both cells (exam · year)
          rowText = [linkText, head !== heading ? head : ""].filter(Boolean).join(" · ");
        } else rowText = linkText;
      } else {
        const tr = $el.closest("tr"); const box = tr.length ? tr : $el.closest("li,p,div");
        // a block holding many paper links is a list, not this paper's row: use only the link's own text then
        rowText = box.find("a[href]").length > 1 ? linkText : tr.length ? tr.find("td,th").toArray().map((c) => clean($(c).text())).filter(Boolean).join(" · ") : clean(box.text());
      }
      if (skipRe && skipRe.test(`${url} ${linkText}`)) return;
      if (keepRe && !keepRe.test(`${decodeURIComponent(url)} ${linkText} ${rowText} ${head}`)) return;
      links.push({ url, link_text: linkText.slice(0, 300), row_text: rowText.slice(0, 300), heading: head.slice(0, 300) });
    } else if (followRe && abs.host === base.host && followRe.test(url)) {
      pages.add(url);
    }
  });
  return { links, pages: [...pages] };
}
