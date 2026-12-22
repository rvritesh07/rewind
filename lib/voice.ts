// How Rewind talks when it reaches out on its own. One line per day, the same for everyone (a joke everybody got is
// shareable), rotating by the date.
//
// Two rules that keep this from ageing badly or landing wrong:
//  - Hinglish and dry wit travel; borrowed slang dates in a year. "Aaj nahi toh kab?" still reads in 2030.
//  - Students meet these during exam season. Cheeky is fine, smug is not: never imply they are behind or lazy.

const papers = (n: number) => (n === 1 ? "1 paper" : `${n} papers`);

/** The daily notification, one a day for everyone with notifications on. Not a paper announcement: it is about their
 *  day, and it must be true whatever happened on the site. Three weeks before one comes round again. */
export const DAILY: { title: string; body: string }[] = [
  { title: "Padhai se breakup mat karo 💔", body: "Bas thoda space do. Phir ek paper khol lo." },
  { title: "Aaj nahi toh kab? 🌚", body: "Kal? Kal toh tumne kal bhi bola tha." },
  { title: "Mummy pooch rahi thi 👀", body: "\"Phone mein kya kar rahe ho?\" Rewind khol lo, sach bol dena." },
  { title: "Chai garam hai ☕", body: "Paper bhi ready hai. Bas tum missing ho." },
  { title: "Syllabus left the chat", body: "Previous year papers are still here. Loyal things." },
  { title: "Reel #47 can wait 📱", body: "One question. Then back to scrolling, we won't tell anyone." },
  { title: "Plot twist 🎬", body: "The question you skip today is the one that shows up. Classic." },
  { title: "Paisa zero, value full 💸", body: "Every paper on Rewind is free. Itna toh dost bhi nahi karte." },
  { title: "Your seniors survived this", body: "Unke papers yahin hain. Raaz bhi yahin hai." },
  { title: "Main character energy ✨", body: "Is opening one previous year paper before dinner." },
  { title: "Hum yaad aaye? 🥲", body: "Koi baat nahi. Hum toh roz yaad karte hain." },
  { title: "Exam hall wali feeling 😶", body: "Usse pehle paper dekh lo, phir \"yeh toh dekha hai\" wali feeling aayegi." },
  { title: "Low effort idea 🛋️", body: "Lie down. Open a paper. Just read the questions. Done for today." },
  { title: "Group study ka sach 🤝", body: "4 log, 3 ghante, 0 questions. Ek paper akele dekh lo." },
  { title: "Breaking news 🚨", body: "Local student opens one paper, feels strangely powerful." },
  { title: "Battery 12%, motivation 4% 🔋", body: "Ek paper ke liye itna kaafi hai." },
  { title: "Don't open this 🙈", body: "Okay, you're curious now. Good. Use that on one paper." },
  { title: "Back bench announcement 📢", body: "Toppers bhi previous year papers hi dekhte hain. Bas batate nahi." },
  { title: "Shaam ho gayi 🌇", body: "Ek paper, das minute, phir poori shaam tumhari." },
  { title: "Teacher's favourite question", body: "Repeats more than Sharma ji's stories. Go find it." },
  { title: "Kuch meetha ho jaaye? 🍫", body: "Pehle ek paper, phir meetha. Deal?" },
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

/** The weekly email as a conversation. Six scripts, so the same shape never reads the same twice: the subject and
 *  every bubble change together. Lowercase on purpose — it is a message, not a newsletter. */
export type Chat = { subject: string; preheader: string; bubbles: string[]; last: string; cta: string; tail: string };
export const CHATS: ((n: number, top: string | null) => Chat)[] = [
  (n, top) => ({
    subject: "your seniors went a bit mad this week",
    preheader: `${papers(n)} uploaded for your courses.`,
    bubbles: ["quick one 👋", `your seniors went a bit mad this week — ${papers(n)} uploaded for the courses you follow.`,
      top ? `${top} got the most. figured you'd want to know before the exam panic 💀` : "figured you'd want to know before the exam panic 💀"],
    last: "free, like always. no login wall, no ads in your face.", cta: "go have a look →",
    tail: "sitting on old papers? upload them once — juniors get them forever.",
  }),
  (n, top) => ({
    subject: "you did nothing and still won",
    preheader: `${papers(n)} showed up for your courses this week.`,
    bubbles: ["so", `${papers(n)} turned up this week for your courses${top ? `, mostly ${top}` : ""}.`, "you did absolutely nothing and still won. nice."],
    last: "they're sitting there, free, whenever you want them.", cta: "claim them →",
    tail: "got papers of your own? one upload and the next batch of juniors is sorted.",
  }),
  (n, top) => ({
    subject: "this is your sign to open rewind",
    preheader: `${papers(n)} new${top ? ` for ${top}` : ""}.`,
    bubbles: ["not to be dramatic", `but ${papers(n)} landed this week for the courses you follow${top ? ` — ${top} especially` : ""}.`, "this is your sign 🫵"],
    last: "no payment, no sign-up wall, nothing. just papers.", cta: "open rewind →",
    tail: "and if you've got old ones lying around, upload them. takes a minute.",
  }),
  (n, top) => ({
    subject: "chai break? read this instead",
    preheader: `${papers(n)} new this week${top ? `, mostly ${top}` : ""}.`,
    bubbles: ["chai break se pehle ek baat ☕", `${papers(n)} went up this week for your courses${top ? `. ${top} got the biggest pile` : ""}.`, "they'll wait. but exams won't."],
    last: "free to open, as always.", cta: "take a look →",
    tail: "upload your old papers sometime — someone's junior is counting on it.",
  }),
  (n, top) => ({
    subject: `${papers(n)}, zero rupees`,
    preheader: "your week on rewind.",
    bubbles: ["small update", `${papers(n)} added this week across the courses you follow${top ? `, ${top} leading` : ""}.`, "cost to you: zero rupees, as usual 💸"],
    last: "no ads in the reader either. that's the whole deal.", cta: "go read →",
    tail: "want to pay it forward? upload a paper you've already finished with.",
  }),
  (n, top) => ({
    subject: "someone uploaded. you benefit.",
    preheader: `${papers(n)} new for your courses.`,
    bubbles: ["someone you've never met", `uploaded papers this week, and ${papers(n)} landed in courses you follow${top ? `, ${top} mostly` : ""}.`, "that's the whole app, really 🤝"],
    last: "free for you, free for whoever comes next.", cta: "see them →",
    tail: "your turn eventually — one upload keeps the chain going.",
  }),
];
export const chatLine = (n: number, top: string | null, at?: Date) => CHATS[dayIndex(CHATS.length, at)](n, top);

/** Which line today gets. Same for everyone, different every day, and it never repeats inside one cycle. */
export const dayIndex = (len: number, at: Date = new Date()) =>
  Math.floor((at.getTime() + 5.5 * 3600_000) / 86400_000) % len; // IST days, so the line changes at midnight in India

export const dailyLine = (at?: Date) => DAILY[dayIndex(DAILY.length, at)];
export const mailLine = (n: number, top: string | null, at?: Date) => MAIL[dayIndex(MAIL.length, at)](n, top);
