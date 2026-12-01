/** A paper's id from what the team pastes: a full link (…/paper/<id>, with or without the site, any query after it) or
 *  just the id. null when it isn't one. */
export function paperIdOf(raw: string): string | null {
  const s = raw.trim();
  return (s.match(/\/paper\/([\w-]{6,80})(?=[/?#]|$)/) || s.match(/^([\w-]{6,80})$/) || [])[1] || null;
}
