import tls from "node:tls";
import { X509Certificate } from "node:crypto";
import { Agent, fetch as ufetch } from "undici";
// Standard crawler format (like Googlebot's): honest bot name + contact URL, with the headers a normal client sends.
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://rewind-pyq.vercel.app";
const UA = `Mozilla/5.0 (compatible; RewindBot/1.1; +${SITE})`;
const BASE_HEADERS: Record<string, string> = {
  "user-agent": UA,
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,application/zip,*/*;q=0.8",
  "accept-language": "en-IN,en;q=0.9,hi;q=0.8",
};
// Some official sites send their security certificate without the middle (intermediate) certificate. Browsers fetch the
// missing one from the address written inside the certificate (AIA); Node does not, and refuses the site. We do what the
// browser does: fetch the named issuer certificate, check that it really signed the site's certificate and that the chain
// ends at a root Node already trusts, then connect again with that certificate added. Verification stays fully on.
const CHAIN_CODES = new Set(["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"]);
const chainAgents = new Map<string, Promise<Agent>>();
function readCert(buf: Buffer) {
  const txt = buf.toString("latin1");
  if (txt.includes("-----BEGIN CERTIFICATE-----")) return new X509Certificate(txt.slice(txt.indexOf("-----BEGIN CERTIFICATE-----")));
  return new X509Certificate(buf); // DER
}
export async function missingIntermediates(host: string, port = 443, roots: readonly string[] = tls.rootCertificates): Promise<string[]> {
  // read the site's own certificate (a TLS hello only; nothing is requested from the site)
  const leaf = await new Promise<tls.PeerCertificate>((res, rej) => {
    const sock = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 10000 }, () => { const c = sock.getPeerCertificate(); sock.end(); res(c); });
    sock.on("error", rej); sock.on("timeout", () => { sock.destroy(); rej(new Error("timed out reading the certificate")); });
  });
  const trusted = roots.map((p) => new X509Certificate(p));
  let cur = new X509Certificate(leaf.raw); const found: string[] = [];
  for (let depth = 0; depth < 4; depth++) {
    if (trusted.some((r) => cur.checkIssued(r) && cur.verify(r.publicKey))) return found; // chain reaches a trusted root
    const url = /CA Issuers - URI:(\S+)/.exec(cur.infoAccess || "")?.[1];
    if (!url) throw new Error("the certificate does not say where its issuer certificate is");
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`issuer certificate download failed (HTTP ${r.status})`);
    const next = readCert(Buffer.from(await r.arrayBuffer()));
    if (!cur.checkIssued(next) || !cur.verify(next.publicKey)) throw new Error("the downloaded issuer certificate did not sign the site's certificate");
    found.push(next.toString()); cur = next;
  }
  throw new Error("the certificate chain does not reach a trusted root");
}
function chainAgent(host: string, port: number) {
  let a = chainAgents.get(host);
  if (!a) {
    a = missingIntermediates(host, port).then((pems) => new Agent({ connect: { ca: [...tls.rootCertificates, ...pems] } }));
    a.catch(() => chainAgents.delete(host)); chainAgents.set(host, a);
  }
  return a;
}
const lastHit = new Map<string, number>();
// sites that refuse requests closer together than this (ms); everyone else gets one request per ~1.2 s
const SLOW_HOSTS: Record<string, number> = { "www.jpsc.gov.in": 2000, "jpsc.gov.in": 2000 };
const robotsCache = new Map<string, Array<{ allow: boolean; path: string }>>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function politeFetch(url: string, init: RequestInit = {}, timeoutMs = 20000) {
  // one request per ~1.2 s per site, even when several papers are being read at once: each call books its own slot
  const host = new URL(url).host; const now = Date.now(); const slot = Math.max(now, (lastHit.get(host) || 0) + (SLOW_HOSTS[host] || 1200));
  lastHit.set(host, slot); if (slot > now) await sleep(slot - now);
  // the time limit covers the whole exchange, body included: a site that answers but then sends the page very slowly (or
  // never finishes) must not hold the run until the server kills it
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(new Error(`timed out after ${Math.round(timeoutMs / 1000)} s (${host})`)), timeoutMs);
  const opts = { ...init, headers: { ...BASE_HEADERS, ...(init.headers || {}) }, signal: ctl.signal, redirect: "follow" as const };
  const u = new URL(url); const port = Number(u.port) || 443;
  // undici's own fetch takes the agent that carries the added certificate
  const viaAgent = async (a: Agent) => (await ufetch(url, { ...(opts as object), dispatcher: a } as Parameters<typeof ufetch>[1])) as unknown as Response;
  try {
    const known = chainAgents.get(u.hostname);
    if (known && u.protocol === "https:") return await viaAgent(await known);
    return await fetch(url, { ...opts, cache: "no-store" });
  } catch (e) {
    const code = (e as { cause?: { code?: string } })?.cause?.code || "";
    if (!ctl.signal.aborted && u.protocol === "https:" && CHAIN_CODES.has(code) && !chainAgents.has(u.hostname)) {
      let a: Agent;
      try { a = await chainAgent(u.hostname, port); }
      catch (fixErr) { clearTimeout(t); const ne = netError(e, host); throw new Error(`${ne.message}; could not add it: ${(fixErr as Error).message}`); }
      try { return await viaAgent(a); }
      catch (e2) { clearTimeout(t); throw ctl.signal.aborted && ctl.signal.reason instanceof Error ? ctl.signal.reason : netError(e2, host); }
    }
    clearTimeout(t); throw ctl.signal.aborted && ctl.signal.reason instanceof Error ? ctl.signal.reason : netError(e, host);
  }
}
// Node reports every network failure as "fetch failed"; the reason is in e.cause ("certificate chain incomplete",
// "connection reset", "name not found", …). Say it plainly so the cause can be fixed.
const NET_CODES: Record<string, string> = {
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "the site's security certificate is sent without its middle (intermediate) certificate",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "the site's security certificate is sent without its middle (intermediate) certificate",
  CERT_HAS_EXPIRED: "the site's security certificate has expired", DEPTH_ZERO_SELF_SIGNED_CERT: "the site uses a self-signed certificate",
  SELF_SIGNED_CERT_IN_CHAIN: "the site's certificate chain contains a self-signed certificate", ERR_TLS_CERT_ALTNAME_INVALID: "the certificate is for a different site name",
  ECONNRESET: "the site closed the connection (firewall?)", ECONNREFUSED: "the site refused the connection", ETIMEDOUT: "the connection timed out (site blocks this region or is down?)",
  UND_ERR_CONNECT_TIMEOUT: "the connection timed out (site blocks this region or is down?)", ENOTFOUND: "the site name was not found (DNS)", EAI_AGAIN: "the site name could not be looked up (DNS)",
  UND_ERR_SOCKET: "the connection broke off", EPROTO: "the secure connection could not be agreed (old TLS?)",
};
function netError(e: unknown, host: string) {
  if (!(e instanceof Error)) return new Error(String(e));
  const c = (e as Error & { cause?: { code?: string; message?: string } }).cause;
  if (!c) return e;
  const code = c.code || ""; const plain = NET_CODES[code] || "";
  return new Error(`${e.message} — ${host}: ${plain || c.message || code}${code ? ` [${code}]` : ""}`);
}
// reading a body after the limit fires throws the same "timed out" error
const why = (e: unknown, signalReason?: unknown) => (signalReason instanceof Error ? signalReason : e instanceof Error ? e : new Error(String(e)));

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
  const t0 = Date.now(); const r = await politeFetch(url, {}, 25000);
  if (!r.ok) {
    // say who refused and how ("Access Denied … Reference #…" from a firewall reads very differently from a missing page)
    const body = await r.text().catch(() => ""); const msg = body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
    const who = ["server", "via", "x-cdn", "cf-ray", "x-akamai-transformed", "x-iinfo"].map((h) => (r.headers.get(h) ? `${h}: ${r.headers.get(h)!.slice(0, 40)}` : "")).filter(Boolean).join(", ");
    throw new Error(`HTTP ${r.status}${who ? ` (${who})` : ""}${msg ? ` — "${msg}"` : ""}`);
  }
  try { return await r.text(); } catch (e) { throw new Error(`page read failed after ${Math.round((Date.now() - t0) / 1000)} s: ${why(e).message}`); }
}

// Download with a size cap so a 900 MB file can't stall a run.
export async function getBinary(url: string, maxBytes: number, opt: Opt = {}): Promise<Uint8Array> {
  if (!opt.skipRobots && !(await allowed(url))) throw new Error("blocked by robots.txt");
  const r = await politeFetch(url, {}, 50000);
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  const len = Number(r.headers.get("content-length") || 0);
  if (len && len > maxBytes) throw new Error(`file too large (${Math.round(len / 1048576)} MB)`);
  const reader = r.body.getReader(); const parts: Uint8Array[] = []; let size = 0;
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); throw new Error("file too large"); } parts.push(value); } }
  catch (e) { throw new Error(`download stopped at ${Math.round(size / 1024)} KB: ${why(e).message}`); }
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

// Pages whose paper list is drawn by JavaScript come back empty to a plain read. The crawl job can read those with
// Obscura (github.com/h4ckf0r0day/obscura, Apache-2.0), a small headless browser, run in its own Docker container so it
// never sees the job's keys. Only in the crawl job — never on the website. Same rules as a plain read: robots.txt,
// the honest RewindBot name, one request per site at a time. No stealth mode: a site that blocks bots stays blocked.
const OBSCURA = process.env.OBSCURA_IMAGE || ""; // e.g. h4ckf0r0day/obscura:0.2.7 (set by the crawl job)
export const canRender = () => !!OBSCURA;
export async function getRendered(url: string, o: Opt = {}): Promise<string> {
  if (!OBSCURA) throw new Error("no browser in this run");
  if (!/^https?:\/\//i.test(url)) throw new Error("not a web address");
  if (!o.skipRobots && !(await allowed(url))) throw new Error("blocked by robots.txt");
  const host = new URL(url).host; const now = Date.now(); const slot = Math.max(now, (lastHit.get(host) || 0) + (SLOW_HOSTS[host] || 1200));
  lastHit.set(host, slot); if (slot > now) await sleep(slot - now);
  const { execFile } = await import("node:child_process");
  return await new Promise<string>((ok, bad) => execFile("docker", ["run", "--rm", "--network", "bridge", "--memory", "1g", OBSCURA,
    "--user-agent", UA, "fetch", url, "--dump", "html", "--wait-until", "load", "--timeout", "30", "--quiet"],
    { maxBuffer: 30 * 1048576, timeout: 60_000, env: { PATH: process.env.PATH || "/usr/bin:/bin" } as unknown as NodeJS.ProcessEnv, encoding: "utf8" },
    (e: Error | null, out: string, err: string) => (e ? bad(new Error(`browser read failed: ${(err || e.message).toString().trim().slice(0, 160)}`)) : ok(out))));
}
