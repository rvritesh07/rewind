// Reads a list page by page, asking each time for the rows after the last one seen ("after"; "from" for a reader
// that only knows OFFSET). Stops at a short page.
export async function allPages<T extends { id: string }>(page: (q: { from: number; after: string }) => Promise<T[]>, size = 1000, max = 200_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += size) {
    const rows = await page({ from, after: out.at(-1)?.id || "" });
    out.push(...rows); if (rows.length < size) break;
  }
  return out;
}
