import { parse, type Block } from "@/components/revi/mdParse";
import { media, pieces, type Piece } from "./blogText";

// An article as it should be read aloud (scripts/voice.ts makes the recording): sentences and the silence after each, in seconds.
export type Said = { text: string; gap: number };
const flat = (p: Piece): string => (typeof p === "string" ? p : p.t === "code" ? p.text : p.kids.map(flat).join(""));
const words = (s: string) => pieces(s.replace(/^\u2060/, "")).map(flat).join("").replace(/₹\s?([\d,.]*\d)/g, "$1 rupees").replace(/\s&\s/g, " and ").replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, "$1").replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:in|com|org|net)\b/gi, (m) => m.split(".").join(" dot ")).replace(/[\p{Extended_Pictographic}\u200d\ufe0f*_#|[\]]/gu, "").replace(/\s+/g, " ").trim();
const stop = (s: string) => (!s || /[.!?:;।]["”')]*$/.test(s) ? s : `${s}.`);
/** Long text in pieces of a few sentences: the voice hurries through long ones, and sounds thin on very short ones. */
export function bits(text: string, max = 320): string[] {
  const out: string[] = [];
  for (const s of text.match(/[^.!?।]+(?:[.!?।](?!\s|$)[^.!?।]*)*[.!?।]*["”')]*\s*/g) || []) { const last = out.length - 1; if (last >= 0 && out[last].length + s.length <= max) out[last] += s; else out.push(s); }
  return out.map((s) => s.trim()).filter(Boolean);
}
function say(b: Block): string {
  if (media(b)) return "";
  switch (b.t) {
    case "p": case "quote": return stop(b.lines.map(words).filter(Boolean).join(" "));
    case "h": return stop(words(b.text));
    case "code": return b.code.split("\n").map(words).filter(Boolean).map(stop).join(" ");
    case "list": return b.items.map((it, k) => `${b.ordered ? `${b.start + k}: ` : ""}${stop(words(it.text.join(" ")))} ${it.sub.map(say).join(" ")}`.trim()).join(" ");
    case "table": return b.rows.map((r) => `${stop(words(r[0] || "")).replace(/\.$/, ":")} ${r.slice(1).map((c, k) => { const w = words(c), h = words(b.head[k + 1] || ""); return w ? stop(b.head.length > 2 && h ? `${h}, ${w}` : w) : ""; }).filter(Boolean).join(" ")}`.trim()).join(" ");
    default: return "";
  }
}
export function spoken(p: { title: string; description: string; body: string }): Said[] {
  const part = (text: string, gap: number): Said[] => { const b = bits(text); return b.map((t, k) => ({ text: t, gap: k === b.length - 1 ? gap : 0.25 })); };
  return [...part(stop(words(p.title)), 0.6), ...part(stop(words(p.description)), 0.9), ...parse(p.body).flatMap((b, k, all) => part(say(b), b.t === "h" ? 0.45 : all[k + 1]?.t === "h" ? 0.95 : 0.55))];
}
