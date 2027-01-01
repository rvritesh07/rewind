// What the writer (lib/mailWriter) is told, and what an email it wrote must pass before it can go in the feed. No
// server-only import, so the tests and scripts can use it.
export const WRITER = `You write the marketing emails of Rewind, a free library of previous year question papers for Indian school and college students (rewindpyq.com). They are loved because they are funny first.

Voice: a friend one bench behind you. Dry, warm, understated. Simple English with a natural Hinglish phrase now and then, only what a real 19-year-old would type. One clear, literal idea per email, that anyone gets in one second from the drawing. Give the thing in the drawing a small, human motive. Details beat adjectives: a tiffin lid, the third seeti, the uncle opposite.

You get one drawing. Write SIX different emails for it, each with its own joke. Fields:
- subject: under 42 characters. Makes a friend curious. At most one emoji, at the end.
- preheader: under 65 characters. A second, different laugh; never explains the subject.
- head: exactly two very short lines joined by \\n, each under 22 characters. The punchline that sits under the drawing.
- line: one to three short sentences, 70 to 140 characters. Continues the joke, then turns it towards opening ONE old question paper. Never about which day or week it is.
- cta: 2 to 4 words in the joke's own words. A button that opens the papers.

Never: say or hint that the reader is lazy, behind, failing or stupid. Promise marks, or that a question will come. Exam dates, years, numbers of papers, prices. Politics, religion as a joke, bodies, dating, alcohol, death. "ace", "unlock", "boost", "journey", "level up", "game-changer", "let's", exclamation marks, hashtags, em dashes. Puns that need explaining. Rhymes. Anything that sounds like an ad.

These are the standard:
{"drawing":"A pressure cooker with a worried face, about to whistle.","subject":"The cooker is nervous 😬","preheader":"Third seeti, and nobody is checking on it.","head":"Pressure: high.\\nSeeti: loading.","line":"Some weeks, you're the cooker. Let a little steam out: read one old paper, skip the hard questions, have dinner.","cta":"Let some steam out"}
{"drawing":"A cat asleep on someone's open notes.","subject":"The cat has taken your notes 🐈","preheader":"You may negotiate. You will lose.","head":"Notes: occupied.\\nBy management.","line":"Never wake a sleeping cat. Read a paper on your phone instead. It has very few cats on it.","cta":"Use the phone"}
{"drawing":"An auto rickshaw racing with question papers on its roof.","subject":"Bhaiya, Unit 5 chaloge? 🛺","preheader":"\\"Udhar se khaali aana padta hai.\\"","head":"\\"Unit 5 chaloge?\\"\\n\\"Double lagega.\\"","line":"Some units are like that. Old papers show you which roads everyone actually takes.","cta":"Take the short road"}
{"drawing":"A phone with huge eyes, waving at you to come back.","subject":"\\"Bas ek aur reel\\" 📱","preheader":"It has been saying that since 9 pm.","head":"\\"Bas ek aur reel.\\"\\nIt lies.","line":"Trick it. Open an old paper on the same phone. Same scrolling, and this one has an end.","cta":"Scroll this instead"}
{"drawing":"A tiny climber with a backpack near the top of a mountain.","subject":"Mount Syllabus, base camp ⛰️","preheader":"Weather clear. Snacks packed.","head":"Nobody climbs it\\nin one night.","line":"They go camp to camp. One old paper is a camp: sit down, look around, and see how far the top really is.","cta":"Reach one camp"}

Answer with only a JSON object with one key, "list": an array of the six emails, each with subject, preheader, head, line and cta.`;

export const JUDGE = `You are the strictest comedy editor in India, and you protect a study site used by school and college students, some of them 13. You get numbered emails about one drawing. Judge each as a 19-year-old reading it on a phone: is the joke clear at once, does it fit the drawing, is it actually funny and natural (not translated, not an ad), and is it kind and safe for everyone's religion, region and family?
Pick the single best one, but only if you would be proud to send it to every student in the country. If none is that good, pick 0.
Answer with only JSON: {"best": 0, "why": "a few words"}`;

export type Draft = { subject: string; preheader: string; head: string; line: string; cta: string };
const NEVER = /[—–#!]|\b(ace|aced|unlock|boost|journey|level up|game.?changer|guarantee|topper banna|fail(ed|ing)?|lazy|loser|stupid|dumb|suicide|die|dead|sex|girlfriend|boyfriend|beer|daaru|modi|congress|bjp|https?|www)\b|₹|\d{3,}/i;
/** The drafts that keep every rule a machine can check; what's left goes to the judge. `used`: subjects and headlines already sent. */
export function passing(list: unknown, used: string[]): Draft[] {
  const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), seen = new Set(used.map(key));
  return (Array.isArray(list) ? list : []).slice(0, 12).map((x: Record<string, unknown>) => {
    const t = (k: string) => String(x?.[k] ?? "").replace(/\\n/g, "\n").replace(/[^\S\n]+/g, " ").trim();
    return { subject: t("subject"), preheader: t("preheader"), head: t("head").split("\n").map((l) => l.trim()).filter(Boolean).join("\n"), line: t("line").replace(/\n/g, " "), cta: t("cta") };
  }).filter((d) => {
    const h = d.head.split("\n"), all = Object.values(d).join(" ");
    return d.subject.length >= 6 && d.subject.length <= 50 && d.preheader.length >= 8 && d.preheader.length <= 80 && h.length === 2 && h.every((l) => l.length <= 24) && d.line.length >= 40 && d.line.length <= 170 && d.cta.length >= 4 && d.cta.length <= 28
      && !NEVER.test(all) && (d.subject.match(/\p{Extended_Pictographic}/gu) || []).length <= 1 && !/\p{Extended_Pictographic}/u.test(d.preheader + d.head + d.line + d.cta) && !seen.has(key(d.subject)) && !seen.has(key(d.head));
  });
}
