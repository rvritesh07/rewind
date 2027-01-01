// Visits, counted by Rewind itself: one number per day and thing (a page, where people came from, phone or computer,
// the hour, a step such as "met the download limit"). No cookie, id, address or name is kept, so nobody can be followed.
export const VISITS_TABLE = "CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, kind TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, k)) WITHOUT ROWID";
/** What people did, in the order of the way to paying (shown in Analytics). */
export const EVENTS = ["signin", "limit", "ask", "askyes", "plus", "checkout"] as const;
export type Ev = (typeof EVENTS)[number];
/** ?s= on links we hand out ourselves: apps like WhatsApp don't say where a tap came from. */
export const TAGS: Record<string, string> = { share: "Shared by a student", wa: "WhatsApp", qr: "QR poster", ig: "Instagram", yt: "YouTube", mail: "Rewind email", push: "Notification" };

const HOSTS: [RegExp, string][] = [
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"], [/(^|\.)(gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai)$/, "Other AI apps"],
  [/(^|\.)google(\.[a-z]{2,3}){1,2}$|googlequicksearchbox$/, "Google"], [/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|brave\.com|yandex\.[a-z]+)$/, "Other search"],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/, "WhatsApp"], [/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)(t\.me|telegram\.org)$|^org\.telegram/, "Telegram"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"], [/(^|\.)(facebook\.com|fb\.com)$/, "Facebook"], [/^mail\.|gmail|outlook\.live/, "Email"],
];
/** Where a visit came from, in words. ref: the page's referrer, tag: ?s=, utm: ?utm_source= */
export function sourceOf(ref: string, tag = "", utm = ""): string {
  if (Object.hasOwn(TAGS, tag)) return TAGS[tag];
  const named = (h: string) => HOSTS.find(([re]) => re.test(h))?.[1];
  const u = utm.toLowerCase().slice(0, 60); if (u && named(u)) return named(u)!;
  let host = ""; try { host = new URL(ref).hostname.toLowerCase(); } catch { /* none, or not an address */ }
  if (!host || /(^|\.)rewindpyq\.com$/.test(host)) return "Direct";
  return named(host) || "Other websites";
}
/** A page's own address, without anything typed after it; null for what isn't counted (the admin, made-up addresses). */
export function pageOf(p: unknown): string | null {
  if (typeof p !== "string" || p.length > 140 || !/^\/[a-z0-9/_-]*$/i.test(p) || /^\/(admin|api|_next|verify)(\/|$)/i.test(p)) return null;
  return p.toLowerCase().replace(/(.)\/+$/, "$1");
}
export type Hit = { p?: unknown; first?: unknown; visit?: unknown; fresh?: unknown; ref?: unknown; tag?: unknown; utm?: unknown; e?: unknown };
/** The counters one message from a page adds to. ua: the browser, hour: now in India. */
export function countersOf(h: Hit, ua: string, hour: number): [kind: string, k: string][] {
  if (!ua || /bot|crawl|spider|slurp|headless|lighthouse|preview|python|curl/i.test(ua)) return [];
  if (typeof h.e === "string") return (EVENTS as readonly string[]).includes(h.e) ? [["ev", h.e]] : [];
  const page = pageOf(h.p); if (!page) return [];
  const s = (x: unknown) => (typeof x === "string" ? x.slice(0, 300) : ""), out: [string, string][] = [["page", page]];
  if (h.visit === true) out.push(["src", sourceOf(s(h.ref), s(h.tag), s(h.utm))], ["hour", String(hour).padStart(2, "0")]);
  if (h.first === true) out.push(["who", h.fresh === true ? "new" : "back"], ["dev", /ipad|tablet/i.test(ua) ? "Tablet" : /mobi|android/i.test(ua) ? "Phone" : "Computer"]);
  return out;
}
