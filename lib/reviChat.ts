// A saved Revi chat: the questions and answers of one conversation, so a student can come back to it on any device.
// Paper answers are already saved per paper (lib/reviHistory lists those); this is for chats with no paper open.
// One row per student and chat, holding the whole conversation as JSON — small, and read only when that chat is opened.
export const REVI_CHAT_TABLE = "CREATE TABLE IF NOT EXISTS revi_chat (user_id TEXT NOT NULL, chat_id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (user_id, chat_id))";

export type ChatTurn = { q: string; a: string };

/** What came from a browser (untrusted): well-formed turns only, newest kept, within a size a row should hold. */
export function cleanChat(x: unknown, maxTurns = 40, maxBytes = 60_000): ChatTurn[] {
  if (!Array.isArray(x)) return [];
  const turns = x.flatMap((t) => {
    const q = typeof t?.q === "string" ? t.q.trim().slice(0, 2000) : "";
    const a = typeof t?.a === "string" ? t.a.trim().slice(0, 20_000) : "";
    return q && a ? [{ q, a }] : [];
  }).slice(-maxTurns);
  // trim from the front until it fits: an old turn is the one a student misses least
  while (turns.length > 1 && JSON.stringify(turns).length > maxBytes) turns.shift();
  return turns;
}

/** The chat's name in "Recent": its first question, short enough for one line. */
export const chatTitle = (turns: ChatTurn[]) => {
  const q = (turns[0]?.q || "").replace(/\s+/g, " ").trim();
  return (q.length > 60 ? `${q.slice(0, 60)}…` : q) || "Chat with Revi";
};
