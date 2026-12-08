// Which post goes out on a given day, with no saved state: the week's pattern (series.json "week") picks the kind, and
// how many times that kind has come up before picks the item from its pool, so each pool is used in turn and nothing
// repeats until the whole pool has been shown.
export const dayNo = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 864e5);
export function plan(iso, week) {
  const n = dayNo(iso), pos = ((n % 7) + 7) % 7, kind = week[pos];
  const before = (list) => list.filter((k) => k === kind).length;
  return { kind, k: Math.floor(n / 7) * before(week) + before(week.slice(0, pos)), n };
}
// the publish day in India (YYYY-MM-DD) of a moment
export const istDay = (t) => new Date(new Date(t).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
// the story's time: 9 am in India (03:30 UTC), the first one at least 30 minutes away (the job runs in the evening, or late)
export const storyAt = (now = Date.now()) => { const d = new Date(now); d.setUTCHours(3, 30, 0, 0); if (d.getTime() < now + 30 * 60e3) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };
// a fixed, well-spread number for a day, so each day picks a different paper (but the same one if run twice)
export const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// A published "asked again and again" guide (app/guides/[slug]/page.tsx) → {subject, body, range, papers, total, qs}.
// shortcut: reads our own page's markup, so a change to that page's classes breaks this; then the job falls back to
// the type post (it never posts a broken one). Upgrade to a JSON route if the guides page changes often.
const ent = (s) => s.replace(/<!-- -->/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
export function guide(html) {
  const h1 = ent((html.match(/<h1[^>]*>([^<]*)<\/h1>/) || [])[1] || "");
  const t = h1.match(/^(.*?) \(([^)]+)\):.*?((?:19|20)\d\d)[–-]((?:19|20)\d\d)$/);
  const ol = (html.split('<ol class="gd-rep">')[1] || "").split("</ol>")[0];
  const qs = [...ol.matchAll(/<li><p>([\s\S]*?)<\/p><div class="gd-meta">([\s\S]*?)<\/div><\/li>/g)].map((m) => {
    const text = ent(m[1]).replace(/\s+([?.,:;!])/g, "$1").trim();
    let at = text.search(/[ऀ-ॿ]/); // the Hindi half; a few Latin words just before it (a term like "NCF 2005") belong to it
    const tail = at < 0 ? null : text.slice(0, at).match(/[.?!]\s+([^.?!/]{1,24})$/); if (tail && /[A-Za-z0-9]/.test(tail[1])) at -= tail[1].length;
    const en = (at < 0 ? text : text.slice(0, at)).replace(/[\s/]+$/, ""), hi = at < 0 ? "" : text.slice(at).trim();
    return { en, hi, years: [...new Set([...m[2].matchAll(/>((?:19|20)\d\d) ·/g)].map((y) => Number(y[1])))].sort() };
  }).filter((q) => q.en.length > 8 && !q.en.endsWith(":") && q.years.length > 1); // "Write short notes on…:" is an instruction, not a question
  if (!t || qs.length < 3) throw new Error("couldn't read the guide");
  const stat = (label) => Number((html.match(new RegExp(`<b>([\\d,]+)</b><span>${label}</span>`)) || [])[1]?.replace(/,/g, "")) || 0;
  return { subject: t[1], body: t[2], from: Number(t[3]), to: Number(t[4]), papers: stat("papers read"), total: stat("repeated questions") || qs.length, qs };
}
