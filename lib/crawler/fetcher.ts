// Standard crawler format (like Googlebot's): honest bot name + contact URL, with the headers a normal client sends.
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://rewind-pyq.vercel.app";
const UA = `Mozilla/5.0 (compatible; RewindBot/1.1; +${SITE})`;
const BASE_HEADERS: Record<string, string> = {
  "user-agent": UA,
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,application/zip,*/*;q=0.8",
  "accept-language": "en-IN,en;q=0.9,hi;q=0.8",
};
const lastHit = new Map<string, number>();
// sites that refuse requests closer together than this (ms); everyone else gets one request per ~1.2 s
const SLOW_HOSTS: Record<string, number> = { "www.jpsc.gov.in": 2000, "jpsc.gov.in": 2000 };
const robotsCache = new Map<string, Array<{ allow: boolean; path: string }>>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function politeFetch(url: string, init: RequestInit = {}, timeoutMs = 20000) {
  // one request per ~1.2 s per site, even when several papers are being read at once: each call books its own slot
  const host = new URL(url).host; const now = Date.now(); const slot = Math.max(now, (lastHit.get(host) || 0) + (SLOW_HOSTS[host] || 1200));
  lastHit.set(host, slot); if (slot > now) await sleep(slot - now);
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try { return await fetch(url, { ...init, headers: { ...BASE_HEADERS, ...(init.headers || {}) }, signal: ctl.signal, redirect: "follow", cache: "no-store" }); }
  finally { clearTimeout(t); }
}

// Respect robots.txt the standard way: a "RewindBot" group wins over "*"; the longest matching rule decides; Allow beats Disallow on a tie.
// A source whose owner gave written permission (crawl_sources.ignore_robots) skips the check.
type Rule = { allow: boolean; path: string };
const ruleRe = (p: string) => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
export async function allowed(url: string) {
  const u = new URL(url); const key = u.origin;
  if (!robotsCache.has(key)) {
    let rules: Rule[] = [];
    try {
      const r = await politeFetch(`${key}/robots.txt`, {}, 8000);
      if (r.ok) {
        const groups: Array<{ ua: string[]; rules: Rule[] }> = []; let cur: { ua: string[]; rules: Rule[] } | null = null; let lastUA = false;
        for (const raw of (await r.text()).split(/\r?\n/)) {
          const line = raw.replace(/#.*/, "").trim(); const i = line.indexOf(":"); if (i < 0) continue;
          const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
          if (k === "user-agent") { if (!lastUA || !cur) { cur = { ua: [], rules: [] }; groups.push(cur); } cur.ua.push(v.toLowerCase()); lastUA = true; }
          else { lastUA = false; if (cur && (k === "allow" || k === "disallow") && v) cur.rules.push({ allow: k === "allow", path: v }); }
        }
        const mine = groups.filter((g) => g.ua.some((x) => x.includes("rewindbot")));
        rules = (mine.length ? mine : groups.filter((g) => g.ua.includes("*"))).flatMap((g) => g.rules);
      }
    } catch { rules = []; }
    robotsCache.set(key, rules);
  }
  const rules = robotsCache.get(key)!; const path = u.pathname + u.search;
  let best: Rule | null = null;
  for (const r of rules) { let ok = false; try { ok = ruleRe(r.path).test(path); } catch { ok = path.startsWith(r.path); }
    if (ok && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; }
  return !best || best.allow;
}
type Opt = { skipRobots?: boolean };

export async function getText(url: string, o: Opt = {}) {
  if (!o.skipRobots && !(await allowed(url))) throw new Error("blocked by robots.txt");
  const r = await politeFetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}${r.headers.get("server") ? ` (server: ${r.headers.get("server")})` : ""}`);
  return r.text();
}

// Download with a size cap so a 900 MB file can't stall a run.
export async function getBinary(url: string, maxBytes: number, opt: Opt = {}): Promise<Uint8Array> {
  if (!opt.skipRobots && !(await allowed(url))) throw new Error("blocked by robots.txt");
  const r = await politeFetch(url, {}, 45000);
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  const len = Number(r.headers.get("content-length") || 0);
  if (len && len > maxBytes) throw new Error(`file too large (${Math.round(len / 1048576)} MB)`);
  const reader = r.body.getReader(); const parts: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); throw new Error("file too large"); } parts.push(value); }
  const out = new Uint8Array(size); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// A form post (for sites whose paper list sits behind a "choose exam" form). Same politeness and robots rules as a page read.
// Returns the response unread so the caller can take just the final address of a redirect and cancel the body.
export async function postForm(url: string, fields: Record<string, string>, o: Opt = {}) {
  if (!o.skipRobots && !(await allowed(url))) throw new Error("blocked by robots.txt");
  const r = await politeFetch(url, { method: "POST", body: new URLSearchParams(fields).toString(), headers: { "content-type": "application/x-www-form-urlencoded", referer: url } });
  if (!r.ok) { await r.body?.cancel().catch(() => {}); throw new Error(`HTTP ${r.status}`); }
  return r;
}
