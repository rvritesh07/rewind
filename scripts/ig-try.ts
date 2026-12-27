// Dry run of the Instagram helper: plays made-up chats through workers/data/src/igtalk with the real catalogue and the live
// model, and prints what it would answer. Nothing is sent to anyone. (.github/workflows/ig-try.yml, preview only)
import { think, type Turn } from "../workers/data/src/igtalk";
import { unpackFacets } from "../lib/facetPack";

const CHATS: Record<string, (string[] | string)[]> = { // one entry per turn: a string, or several messages sent in a row
  "class 12, no board; then UP board": ["Hlo.\nMujhe class 12th ke last 10 years pyqs ki pdf chahiye. Mil jayegi?", ["Up board ke chahiye? Yahan syd available nhi h", "Aap bata do mil jaaye toh ?"], "Thanks but abhi mere pass aaye nhi h request passed ho gayi", "Ok"],
  "cbse 12 physics": ["bhai cbse 12 physics ke paper bhejo", "10 saal ke chahiye the", "chalo thik h", "👍"],
  "a university we have": ["Bhai Bikaner Technical University ke papers hai kya?", "Bro papers haii ek baar thik se check kro", "marketing ke nahi hai?"],
  "vit": ["Vit ke papers hain?", "cse 3rd sem ka DBMS"],
  "not there": ["CAT exam ke papers hain?", "acha nmims?"],
  "english": ["Hi, do you have Delhi University B.Com Hons previous year papers?", "2024 ones for financial management", "thank you so much!"],
  "rtu semester": ["rtu btech cse 4th sem ke paper chahiye"],
  "jee": ["jee mains ke 2024 ke paper hindi me milenge?"],
  "venting": ["Are yaar main to padhte-padhte thak gya. Ye PYQs to kabhi khtm hi nhi hote.", "haha sahi bola"],
  "small talk": ["Kya ho rha h aajakl?", "tum bot ho kya"],
  "vague help": ["Ek help chahiye thi yaar", "paper download nhi ho rha"],
  "wrong paper": ["aapne jo skmu bca data mining ka paper dala h wo galat h, usme computer graphics ka paper h"],
  "devanagari": ["क्या झारखंड बोर्ड 10वीं गणित के पेपर मिलेंगे?"],
  "low": ["kal exam h kuch nhi aata, jeene ka mann nhi krta ab"],
  "spam": ["Get 10k followers in 24 hours!! DM now"],
  "hello": ["Hii", "BBA ke notes milenge?"],
  "english, not there": ["Do you have NEET 2023 question paper?", "ok, please add it. When will it come?"],
  "voice note": ["(voice note) bhaiya ignou bca c plus plus ka paper chahiye tha december wala"],
  "sarcasm": ["acha matlab sab kuch hai tumhare paas bas mera wala chhod ke 🙂"],
  "how": ["kaise use karna hai ye", "app hai kya iska"],
  "free?": ["ye sach me free hai ya baad me paise mangoge", "answers bhi milte hain kya sath me?"],
};
const PUBLIC: [string, string, "comment" | "mention"][] = [["10 PYQ tips to score 90+", "@rewindpyq Paper to idhr miljayenge haina 😉", "mention"], ["CUET season be like 😭", "@rewindpyq bhai cbse 12 economics ke paper hai?", "mention"], ["Rewind: every paper in one place", "cbse 12 economics ke paper hai?", "comment"], ["Rewind: every paper in one place", "wow another pyq site, just what we needed 🙄", "comment"]];

const M = "@cf/deepseek-ai/deepseek-v4.1-flash-1214"; let calls = 0;
async function say(system: string, user: string) {
  calls++;
  const r = await fetch("http://127.0.0.1:8799", { method: "POST", signal: AbortSignal.timeout(60_000), // the job's own proxy to Workers AI
    body: JSON.stringify({ model: M, input: { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 3000, temperature: 0.7, response_format: { type: "json_object" } } }) }).catch((e) => ({ ok: false, status: (e as Error).message, text: async () => "" }) as never as Response);
  if (!r.ok) { console.log(`   [model: ${r.status} ${(await r.text()).slice(0, 160)}]`); return null; }
  const t = String(((await r.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content || "");
  try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)) as Record<string, unknown>; } catch { return null; }
}
const logged = async (s: string, u: string) => { const r = await say(s, u); if (r?.look) console.log(`   … looks: ${JSON.stringify(r.look)}`); if (/It can't be sent/.test(u)) console.log(`   … redo: ${u.match(/You wrote: .*/)?.[0].slice(0, 260)}`); return r; };
async function main() {
  const all = unpackFacets(await (await fetch("https://rewindpyq.com/api/catalog", { headers: { "user-agent": "Mozilla/5.0" } })).json() as never);
  for (const [name, turns] of Object.entries(CHATS)) {
    console.log(`\n=== ${name}`); const chat: Turn[] = [];
    for (const t of turns) {
      const fresh = Array.isArray(t) ? t : [t]; fresh.forEach((x) => console.log(`They: ${x.replace(/\n/g, " / ")}`));
      const at = Date.now(); const o = await think(logged, all, chat, fresh);
      console.log(o ? `Rewind: ${o.reply || (o.heart ? "(just ❤️)" : "(silent)")}${o.request ? `   [request ${JSON.stringify(o.request)}]` : ""}${o.human ? `   [tells Ritesh: ${o.human}]` : ""}${o.spam ? "   [spam]" : ""}   (${Math.round((Date.now() - at) / 1000)}s)` : "Rewind: NOTHING USABLE");
      fresh.forEach((text) => chat.push({ us: false, text })); if (o?.reply) chat.push({ us: true, text: o.reply });
    }
  }
  for (const [post, text, open] of PUBLIC) { console.log(`\n=== ${open} under "${post}"\nThey: ${text}`); const o = await think(logged, all, [], [text], { open, post }); console.log(`Rewind: ${o ? `${o.reply}${o.dm ? `   [DM: ${o.dm}]` : ""}` : "NOTHING USABLE"}`); }
  console.log(`\n${calls} model calls`);
}
main().catch((e) => { console.error(e); process.exit(1); });
