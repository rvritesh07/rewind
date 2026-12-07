// Calls to our Cloudflare data service (rewind-data). On Cloudflare the site reaches it through the DATA service
// binding (wrangler.jsonc): one of our Workers can't fetch another by its workers.dev address. Locally it's a plain fetch.
type Binding = { fetch: typeof fetch };
const binding = () => (globalThis as unknown as Record<symbol, { env?: { DATA?: Binding } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.DATA;
export function dataFetch(url: string, init?: RequestInit) {
  const b = binding();
  return b ? b.fetch(url, init) : fetch(url, init);
}
