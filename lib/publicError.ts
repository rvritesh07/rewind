// What a visitor sees when the server fails: a plain sentence, never the database's own message (limits, SQL,
// links to provider docs). The real message goes to the server log.
const BUSY = /exceeded|limit|quota|too many|overloaded|D1_ERROR|SQLITE_BUSY|timed? ?out/i;

/** The sentence to show for a server error, logged under `where`. */
export function publicError(e: unknown, where: string): string {
  const m = e instanceof Error ? e.message : String(e);
  console.error(where, m);
  return BUSY.test(m) ? "Rewind is busy right now. Please try again in a little while." : "Something went wrong. Please try again.";
}
