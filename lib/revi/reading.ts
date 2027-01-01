import "server-only";
import { after } from "next/server";
import type { Read } from "@/lib/aiServer";

/** A paper being read, as it happens: {"found": n} each time another question turns up, then the finished reply on the
 *  last line. It is read to the end (and saved) even if the student leaves. */
export function reading(read: (found: (n: number) => void) => Promise<Read>, reply: (r: Read) => Promise<object>) {
  const enc = new TextEncoder(); let gone = false;
  const stream = new ReadableStream({
    cancel() { gone = true; },
    start(c) {
      const put = (o: object) => { if (gone) return; try { c.enqueue(enc.encode(`${JSON.stringify(o)}\n`)); } catch { gone = true; } };
      put({ found: 0 });
      after((async () => {
        try { put(await reply(await read((found) => put({ found })))); }
        catch (e) { console.error("ai read", (e as Error).message); put({ error: "Revi couldn't read this paper right now. Please try again in a minute." }); }
        try { c.close(); } catch { /* already closed */ }
      })());
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
