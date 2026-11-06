import "server-only";
import { adminClient } from "./supabaseAdmin";
import { HUMAN_COOKIE } from "./human";

// Limits for opening/downloading paper files. A student revising opens a few papers an hour; a bulk downloader needs hundreds.
// Per browser (the Turnstile pass) is strict; per IP is looser because a whole college Wi-Fi or mobile network can share one IP.
const RULES: { win: number; browser: number; ip: number }[] = [
  { win: 600, browser: 25, ip: 120 },     // 10 minutes
  { win: 3600, browser: 60, ip: 300 },    // 1 hour
  { win: 86400, browser: 200, ip: 1500 }, // 1 day
];

const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
const passId = (req: Request) => (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${HUMAN_COOKIE}=([^;]+)`))?.[1]?.split(".")[1] || "";

/** Returns a 429 response when this visitor is downloading too fast, otherwise null. Never blocks on a database hiccup. */
export async function downloadLimit(req: Request): Promise<Response | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const ip = ipOf(req); const pid = passId(req);
  try {
    const sb = adminClient();
    for (const r of RULES) {
      const calls = [sb.rpc("rate_hit", { p_keys: [`dl:ip:${ip}`], p_window_s: r.win, p_max: r.ip })];
      if (pid) calls.push(sb.rpc("rate_hit", { p_keys: [`dl:b:${pid}`], p_window_s: r.win, p_max: r.browser }));
      const res = await Promise.all(calls);
      if (res.some((x) => x.data === false)) return tooMany(r.win);
    }
  } catch { /* fail open: a slow counter must not stop real students */ }
  return null;
}

function tooMany(win: number) {
  const wait = win === 600 ? "10 minutes" : win === 3600 ? "an hour" : "tomorrow";
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Slow down</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px;color:#0E2240;text-align:center"><h1 style="font-family:Georgia,serif">That's a lot of papers!</h1><p>To protect Rewind from bulk downloading, there's a limit on how many papers one person can open at a time. Please try again in ${wait}.</p><p><a href="/" style="color:#1F6FD6;font-weight:700">Back to Rewind</a></p></body>`;
  return new Response(html, { status: 429, headers: { "content-type": "text/html; charset=utf-8", "retry-after": String(win), "cache-control": "no-store" } });
}
