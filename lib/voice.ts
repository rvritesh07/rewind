// How Rewind talks when it reaches out on its own. The facts are the same every time — n new papers for a course —
// so the line has to carry the interest. One line per day, the same for everyone (a joke everybody got is shareable),
// rotating by the date so nobody sees the same one twice in a fortnight.
//
// Two rules that keep this from ageing badly or landing wrong:
//  - Hinglish and dry wit travel; borrowed slang dates in a year. "Aaj nahi toh kab?" still reads in 2030.
//  - Students meet these during exam season. Cheeky is fine, smug is not: never imply they are behind or lazy.

export type Pick = { n: number; program: string; body: string };
const papers = (n: number) => (n === 1 ? "1 paper" : `${n} papers`);
const where = (p: Pick) => `${p.program} · ${p.body}`;

/** The notification: a title that earns the tap, and a body that still says what it is. */
export const PUSH: ((p: Pick) => { title: string; body: string })[] = [
  (p) => ({ title: "Papers just dropped 👀", body: `${papers(p.n)} for ${where(p)}. Your seniors suffered so you don't have to.` }),
  (p) => ({ title: "Aaj nahi toh kab? 📄", body: `${papers(p.n)} added for ${where(p)}. Free, like always.` }),
  (p) => ({ title: "Plot twist", body: `${papers(p.n)} for ${where(p)} just went up. Your syllabus didn't see it coming.` }),
  (p) => ({ title: "Breaking 🚨", body: `${papers(p.n)} for ${where(p)}. No ads, no paywall, no drama.` }),
  (p) => ({ title: "Your future self says thanks", body: `${papers(p.n)} for ${where(p)}. Open now, panic less later.` }),
  (p) => ({ title: "Someone uploaded. You benefit.", body: `${papers(p.n)} for ${where(p)} are up on Rewind.` }),
  (p) => ({ title: "New papers, who dis 📬", body: `${papers(p.n)} for ${where(p)}. Go on, have a look.` }),
  (p) => ({ title: "Chai first, then this ☕", body: `${papers(p.n)} added for ${where(p)}. They'll wait, but not forever.` }),
  (p) => ({ title: "Thoda sa syllabus aur 📚", body: `${papers(p.n)} for ${where(p)} just landed on Rewind.` }),
  (p) => ({ title: "We found, you read 🔎", body: `${papers(p.n)} for ${where(p)}, free to open.` }),
  (p) => ({ title: "Guess what just dropped", body: `${papers(p.n)} for ${where(p)}. Not a series finale, but close.` }),
  (p) => ({ title: "Caught these for you 🎣", body: `${papers(p.n)} for ${where(p)}, fresh on Rewind.` }),
  (p) => ({ title: "Seniors: 1. Syllabus: 0.", body: `${papers(p.n)} for ${where(p)} are up, thanks to someone's upload.` }),
  (p) => ({ title: "Zero rupees, as usual 💸", body: `${papers(p.n)} for ${where(p)}. Still free, still no login walls.` }),
];

/** The weekly email: subject, the grey preview line, the pill, and the two-tone headline. */
export const MAIL: ((n: number, top: string | null) => { subject: string; preheader: string; status: string; title: [string, string] })[] = [
  (n, top) => ({ subject: `${papers(n)}. One week. Zero rupees.`, preheader: top ? `Mostly ${top}.` : "Your week on Rewind.", status: "Your week on Rewind", title: ["Your week,", "in papers."] }),
  (n, top) => ({ subject: "Your course had a busy week 👀", preheader: `${papers(n)}${top ? `, mostly ${top}` : " this week"}.`, status: "This week on Rewind", title: ["Fresh papers,", "for your courses."] }),
  (n, top) => ({ subject: `We found ${papers(n)} so you didn't have to`, preheader: top ? `Starting with ${top}.` : "All free to read.", status: "Found this week", title: ["Found and filed,", "ready to read."] }),
  (n, top) => ({ subject: `${papers(n)} landed this week 📄`, preheader: top ? `${top} had the busiest week.` : "Have a look.", status: "Fresh this week", title: ["Just landed,", "waiting for you."] }),
  (n, top) => ({ subject: "Seniors uploaded. You win.", preheader: `${papers(n)}${top ? ` for ${top}` : ""}, free as always.`, status: "Thanks to your seniors", title: ["Seniors uploaded,", "you win."] }),
  (n, top) => ({ subject: "Thoda aur syllabus, thoda aur confidence", preheader: `${papers(n)}${top ? ` for ${top}` : ""} on Rewind.`, status: "Your week on Rewind", title: ["Thoda aur syllabus,", "thoda aur confidence."] }),
];

/** Which line today gets. Same for everyone, different every day, and it never repeats inside one cycle. */
export const dayIndex = (len: number, at: Date = new Date()) =>
  Math.floor((at.getTime() + 5.5 * 3600_000) / 86400_000) % len; // IST days, so the line changes at midnight in India

export const pushLine = (p: Pick, at?: Date) => PUSH[dayIndex(PUSH.length, at)](p);
export const mailLine = (n: number, top: string | null, at?: Date) => MAIL[dayIndex(MAIL.length, at)](n, top);
