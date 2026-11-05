import * as cheerio from "cheerio";
import type { Link, Source } from "./types";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const HEADINGS = "h1,h2,h3,h4,h5,h6,caption,legend,.title,.heading";

// Read one listing page: every paper link with its own text, its table row and the nearest heading above it.
// rewrite_from / rewrite_to: when a site links to a page per paper (".../x.html") whose PDF sits at a predictable address (".../x.pdf").
export function extractLinks(html: string, pageUrl: string, src: Pick<Source, "link_pattern" | "follow_pattern" | "exclude_pattern" | "rewrite_from" | "rewrite_to">) {
  const $ = cheerio.load(html);
  const linkRe = new RegExp(src.link_pattern, "i");
  const followRe = src.follow_pattern ? new RegExp(src.follow_pattern, "i") : null;
  const skipRe = src.exclude_pattern ? new RegExp(src.exclude_pattern, "i") : null;
  const rwRe = src.rewrite_from ? new RegExp(src.rewrite_from, "i") : null;
  const base = new URL(pageUrl);
  const links: Link[] = []; const pages = new Set<string>(); const seen = new Set<string>();
  let heading = "";
  $("body *").each((_, el) => {
    const $el = $(el);
    if ($el.is(HEADINGS)) { const t = clean($el.text()); if (t && t.length < 160) heading = t; return; }
    if (!$el.is("a[href]")) return;
    const href = ($el.attr("href") || "").trim();
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel):/i.test(href)) return;
    let abs: URL; try { abs = new URL(href, base); } catch { return; }
    if (!/^https?:$/.test(abs.protocol)) return;
    abs.hash = "";
    if (rwRe && rwRe.test(abs.toString())) { try { abs = new URL(abs.toString().replace(rwRe, src.rewrite_to || "")); } catch { return; } }
    const url = abs.toString();
    if (linkRe.test(abs.pathname + abs.search)) {
      if (seen.has(url)) return; seen.add(url);
      const tr = $el.closest("tr"); const box = tr.length ? tr : $el.closest("li,p,div");
      const linkText = clean($el.text());
      // a block holding many paper links is a list, not this paper's row: use only the link's own text then
      const rowText = box.find("a[href]").length > 1 ? linkText : tr.length ? tr.find("td,th").toArray().map((c) => clean($(c).text())).filter(Boolean).join(" · ") : clean(box.text());
      if (skipRe && skipRe.test(`${url} ${linkText}`)) return;
      links.push({ url, link_text: linkText, row_text: rowText.slice(0, 300), heading });
    } else if (followRe && abs.host === base.host && followRe.test(url)) {
      pages.add(url);
    }
  });
  return { links, pages: [...pages] };
}
