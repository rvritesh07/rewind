import "server-only";
// One Revi answer from Google Gemini, streamed: onText gets each new piece as it is written, so the student watches
// the answer appear instead of waiting for all of it. The fast model goes first (it starts writing in a second or two);
// a model that hasn't started within 8 seconds is dropped for the next one.
const KEY = () => process.env.GEMINI_API_KEY || process.env.rewind_API_Key || process.env.REWIND_API_KEY;
export const streamEnabled = () => Boolean(KEY());

/** o.work: a numerical or a proof, so the model thinks longer before the first word. o.images: the question's diagrams, or a whole paper.
 *  o.long: a whole paper read into its questions — a slow start and a long reply.
 *  temp: 0.3 for an answer key, where the same question should always get the same answer; chat asks for a little more
 *  so it reads like a person talking rather than a form letter. */
export async function streamAnswer(system: string, user: string, onText: (t: string) => void, budgetMs = 90_000, temp = 0.3, o: { work?: boolean; images?: { mime: string; data: string }[]; long?: boolean } = {}): Promise<{ model: string; tried?: string; cut?: boolean } | { error: string; partial: boolean }> {
  const key = KEY(); if (!key) return { error: "no AI key set", partial: false };
  const deadline = Date.now() + budgetMs; const errs: string[] = []; let sent = false;
  // gemini-3.5-flash was in this list and no longer exists, so every time the first model was slow Revi spent a whole
  // request being told so before trying anything that could answer. The alias is second because it always resolves.
  for (const model of [...new Set([process.env.GEMINI_ANSWER_MODEL, "gemini-3.5-flash-lite", "gemini-flash-latest"].filter(Boolean) as string[])]) {
    const left = deadline - Date.now(); if (left < 8000) break;
    const ctl = new AbortController(); let t = setTimeout(() => ctl.abort(), Math.min(left, o.long ? 70_000 : o.work || o.images?.length ? 35_000 : 14_000)); // until the first words: with a shorter list there is room to wait a little longer before giving up
    const writing = () => { clearTimeout(t); t = setTimeout(() => ctl.abort(), deadline - Date.now()); };
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, { method: "POST", signal: ctl.signal, cache: "no-store",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [...(o.images || []).map((i) => ({ inlineData: { mimeType: i.mime, data: i.data } })), { text: user }] }],
          generationConfig: { temperature: temp, maxOutputTokens: o.long ? 40_000 : o.work ? 10_000 : 4096, // the thinking counts too
            thinkingConfig: /2\.5/.test(model) ? { thinkingBudget: 512 } : { thinkingLevel: o.work ? "high" : "low" } } }) });
      if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); errs.push(`${model}: ${j?.error?.message || `HTTP ${r.status}`}`); continue; }
      const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = "", finish = "";
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          try {
            const j = JSON.parse(line.slice(5)); const cand = j?.candidates?.[0];
            for (const p of cand?.content?.parts || []) if (!p.thought && p.text) { if (!sent) writing(); onText(p.text); sent = true; }
            if (cand?.finishReason) finish = cand.finishReason;
          } catch { /* a partial line */ }
        }
      }
      if (sent) return { model, ...(finish === "MAX_TOKENS" ? { cut: true } : {}), ...(errs.length ? { tried: errs.join(" | ") } : {}) };
      errs.push(`${model}: empty answer (${finish || "no text"})`);
    } catch (e) {
      errs.push(`${model}: ${(e as Error).name === "AbortError" ? "took too long" : (e as Error).message}`);
      if (sent) return { error: errs.join(" | "), partial: true }; // cut off half way: don't start again on top of it
    } finally { clearTimeout(t); }
  }
  return { error: errs.join(" | ") || "no model answered", partial: sent };
}
