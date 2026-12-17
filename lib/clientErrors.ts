// Which crashes from a student's browser are worth a row in D1 and a push to Ritesh's phone (components/ErrorReport).
// Most of what a public site sees is not its own code, and every junk report is a D1 write plus an alert that trains
// you to ignore the real ones.

// Not ours. Extensions, other sites, and the bridges that in-app browsers (Instagram, Facebook, WhatsApp, and the
// Android WebView) inject into every page they open — their scripts, their failures, nothing we can fix.
const NOT_OURS =
  /ResizeObserver loop|chrome-extension:|moz-extension:|safari-extension:|AbortError|Load failed|Failed to fetch|NetworkError|WebViewJavascriptBridge|ReactNativeWebView|__gCrWeb|_AutofillCallbackHandler|instantSearchSDK|FB_IAB|webkit\.messageHandlers/i;

// A page left open across a deploy: its JS files have new names now, so the old ones 404. The student's page is half
// dead, and the browser often throws a second, confusing error when it parses the 404 page as JavaScript. Reloading
// is the fix, not a bug report.
const STALE_BUILD =
  /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|dynamically imported module|Importing a module script failed/i;

export type Verdict = "report" | "drop" | "reload";

export function judge(message: string, stack = ""): Verdict {
  const both = `${message} ${stack}`;
  if (!message.trim()) return "drop";
  // a cross-origin script's error, with nothing in it. Tested on its own: it is the whole message, and the old
  // filter anchored it against message + stack, where the trailing space meant it never once matched.
  if (/^Script error\.?$/i.test(message.trim())) return "drop";
  if (STALE_BUILD.test(both)) return "reload";
  if (NOT_OURS.test(both)) return "drop";
  return "report";
}

/** Once per ten minutes at most, so a file that is genuinely missing can't put the page in a reload loop. */
export const GAP_MS = 600_000;
export function shouldReload(now: number, last: string | null): boolean {
  const t = Number(last);
  return !last || !Number.isFinite(t) || now - t > GAP_MS;
}
