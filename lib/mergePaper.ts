import "server-only";
import { d1Batch } from "@/lib/d1";

/** One paper published twice: `drop` is unpublished and its address forwards to `keep` (the paper page reads
 *  paper_merges); saved copies move over; earlier merges into `drop` now point at `keep`. Nothing is deleted, so a
 *  wrong merge is undone by publishing `drop` again and removing its paper_merges row. */
export function mergePaper(keep: string, drop: string, score: number | null, how: string) {
  return d1Batch([
    { sql: "UPDATE papers SET published = 0 WHERE id = ?", params: [drop] },
    { sql: "INSERT OR REPLACE INTO paper_merges (from_id, to_id, score, how) VALUES (?, ?, ?, ?)", params: [drop, keep, score, how] },
    { sql: "UPDATE paper_merges SET to_id = ? WHERE to_id = ?", params: [keep, drop] },
    { sql: "INSERT OR IGNORE INTO saved_papers (user_id, paper_id, created_at) SELECT user_id, ?, created_at FROM saved_papers WHERE paper_id = ?", params: [keep, drop] },
    { sql: "DELETE FROM saved_papers WHERE paper_id = ?", params: [drop] },
  ]);
}
