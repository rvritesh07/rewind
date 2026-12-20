// Fetches each institution's own logo from its own website, so a new board or university arrives with its real mark
// instead of a monogram and nobody has to add one by hand.
//
// What this must never become: a fetch that happens while a student is looking at a page. It runs on GitHub's free
// machines, writes the files into public/logos, and a workflow commits them. Serving is then a static file off the
// CDN — no Worker, no R2 read, no database read, nothing per visit. The whole feature costs one D1 query a month.
//
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/logos.ts [how-many]
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { d1All } from "../lib/d1";
import { LOGO_NAMES } from "../lib/bodyLogo";

type Body = { id: string; name: string; short_name: string | null; website: string; category_id: string };
const DIR = "public/logos", TRIED = "scripts/logos.tried.json", OUT = "lib/bodyLogoAuto.ts";
const LIMIT = Number(process.argv[2] || 40);
const MIN_PX = 48, UA = "RewindLogoBot/1.0 (+https://rewindpyq.com; one icon per site, once)";

// Government bodies keep the State Emblem of India, which the law reserves for government use, and the IIT-run exams
// change their mark with the year. Those stay on a monogram on purpose — see lib/bodyLogo.
const SKIP_CATEGORY = /gov|commission/i;

const tried: Record<string, string> = existsSync(TRIED) ? JSON.parse(readFileSync(TRIED, "utf8")) : {};
const already = new Set(LOGO_NAMES.flatMap(([, names]) => names));

const get = async (url: string, as: "text" | "bin") => {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12_000), redirect: "follow" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return as === "text" ? await r.text() : new Uint8Array(await r.arrayBuffer());
};

/** The icon a page declares for itself, biggest first, falling back to /favicon.ico. Pure, so it can be tested
 *  against real markup without going near anyone's server. */
export async function pickIcon(html: string, site: string): Promise<string> {
  const base = new URL(site);
  if (html) {
    const { load } = await import("cheerio"); const $ = load(html);
    const found = $('link[rel~="apple-touch-icon"], link[rel~="icon"], link[rel~="shortcut"]').toArray()
      .map((el) => ({ href: ($(el).attr("href") || "").trim(), size: Math.max(0, ...String($(el).attr("sizes") || "").split(/[x\s]/).map(Number).filter(Number.isFinite)) }))
      .filter((x) => x.href && !/^data:/i.test(x.href) && !/\.svg($|\?)/i.test(x.href)) // an SVG here is usually a wordmark that shrinks to mush
      .sort((a, b) => b.size - a.size)[0];
    if (found) { try { return new URL(found.href, base).href; } catch { /* a broken href: fall through */ } }
  }
  return new URL("/favicon.ico", base).href;
}

export async function iconUrl(site: string): Promise<string> {
  let html = ""; try { html = await get(new URL(site).href, "text") as string; } catch { /* no home page: try the default path */ }
  return pickIcon(html, site);
}

export async function one(b: Body): Promise<string> {
  const sharp = (await import("sharp")).default;
  const bytes = await get(await iconUrl(b.website), "bin") as Uint8Array;
  const img = sharp(Buffer.from(bytes), { animated: false });
  const m = await img.metadata();
  if (!m.width || !m.height) throw new Error("not an image");
  if (Math.min(m.width, m.height) < MIN_PX) throw new Error(`too small (${m.width}x${m.height})`);
  const file = `a-${b.id.slice(0, 8)}`;
  // contained, never cropped: a crest cut off at the edges is worse than a monogram
  await img.resize(64, 64, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .webp({ quality: 82 }).toFile(`${DIR}/${file}.webp`);
  return file;
}

async function main() {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  // only institutions whose papers are actually on the site: a logo nobody can see is not worth a request to
  // someone else's server, and it keeps this to tens of fetches rather than 1,460
  const rows = await d1All<Body>(`SELECT DISTINCT b.id, b.name, b.short_name, b.website, b.category_id
    FROM bodies b JOIN programs pr ON pr.body_id = b.id JOIN subjects s ON s.program_id = pr.id
    JOIN papers p ON p.subject_id = s.id AND p.published
    WHERE b.active AND b.website IS NOT NULL AND b.website != '' ORDER BY b.name`);
  const todo = rows.filter((b) => !already.has(b.name) && !already.has(b.short_name || "") && !tried[b.id] && !SKIP_CATEGORY.test(b.category_id)).slice(0, LIMIT);
  console.log(`${rows.length} institution(s) with papers and a website, ${todo.length} to look at now`);

  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(tried)) if (v.startsWith("ok ")) map[v.slice(3)] = `a-${k.slice(0, 8)}`;
  let got = 0;
  for (const b of todo) {
    try { const file = await one(b); tried[b.id] = `ok ${b.name}`; map[b.name] = file; if (b.short_name) map[b.short_name] = file; got++; console.log(`✓ ${b.name}`); }
    catch (e) { tried[b.id] = `no ${(e as Error).message.slice(0, 60)}`; console.log(`· ${b.name}: ${(e as Error).message.slice(0, 60)}`); }
  }
  writeFileSync(TRIED, JSON.stringify(tried, null, 1));
  writeFileSync(OUT, `// Generated by scripts/logos.ts — do not edit by hand.\n// Each institution's own icon, taken once from its own website. Curated logos in lib/bodyLogo win over these.\nexport const AUTO_LOGOS: Record<string, string> = ${JSON.stringify(map, null, 1)};\n`);
  console.log(`${got} new logo(s); ${Object.keys(map).length} in all`);
}
if (process.argv[1]?.endsWith("logos.ts")) main().catch((e) => { console.error(e); process.exit(1); });
