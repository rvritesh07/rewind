// The structured data Google reads, written as one object with an "@graph" rather than a bare array of objects.
// Both are valid JSON-LD and Google treats them the same, but a bare array has no "@context" of its own, and the
// readers that aren't Google — browser extensions, in-app browsers, SEO tools — tend to assume there is one and
// throw on it. One of those threw on a student's /account page; this is what it was reading.
type Node = Record<string, unknown>;

/** One <script type="application/ld+json"> body for the nodes given, safe to put straight into HTML. */
export function ldJson(nodes: Node | Node[]): string {
  const list = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
  const graph = list.map(({ "@context": _drop, ...rest }) => rest);
  const doc = { "@context": "https://schema.org", ...(graph.length === 1 ? graph[0] : { "@graph": graph }) };
  return JSON.stringify(doc).replace(/</g, "\\u003c"); // never let a stray "<" end the script early
}
