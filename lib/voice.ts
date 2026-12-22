// How Rewind talks when it reaches out on its own. One line per day, the same for everyone (a joke everybody got is
// shareable), rotating by the date.
//
// Two rules that keep this from ageing badly or landing wrong:
//  - Hinglish and dry wit travel; borrowed slang dates in a year. "Aaj nahi toh kab?" still reads in 2030.
//  - Students meet these during exam season. Cheeky is fine, smug is not: never imply they are behind or lazy.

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

/** The weekly email, one a week to every account: a poster that is the joke (public/email/w/<id>.jpg), one line and
 *  one button. Each has its own look, so two weeks never feel like the same template; `null` is the week it is a plain
 *  message instead. `alt` carries the joke for inboxes that hide pictures. Nothing here may depend on a student's courses
 *  or on what was uploaded: it has to be true for everyone. */
export type Poster = { id: string; bg: string; ink: string; btn: string; btnInk: string; alt: string };
export type Weekly = { subject: string; preheader: string; lines: string[]; cta: string; path: string; poster: Poster | null };
export const WEEKLY: Weekly[] = [
  { subject: "It came in 2019. It's coming back 🎬", preheader: "Question 7. In exam halls soon.", lines: ["don't meet it for the first time in the exam hall."], cta: "Watch the trailer", path: "/papers",
    poster: { id: "film", bg: "#1B0605", ink: "#FBEBD0", btn: "#E2452F", btnInk: "#FFFFFF", alt: "QUESTION 7. It came in 2019. It came in 2022. This year, it remembers you. In exam halls soon." } },
  { subject: "Yet to bat 🏏", preheader: "Syllabus: 312/4. You: padding up.", lines: ["one paper this evening and you're off the mark."], cta: "Go in to bat", path: "/papers",
    poster: { id: "score", bg: "#0F3D2A", ink: "#F4F1E4", btn: "#FFD43B", btnInk: "#16181D", alt: "Aaj ka match. Syllabus: 312/4. You: yet to bat. Need 1 paper from 1 evening." } },
  { subject: "ek baat bolni thi", preheader: "Not a sale. Not an OTP.", lines: ["ek baat bolni thi 👋", "tumhare seniors ne poore exam season ke papers yahan chhod diye hain. free mein.", "bas itna hi. ab reel dekh lo, ya ek paper."], cta: "ek paper dekh lete hain →", path: "/papers", poster: null },
  { subject: "LOST: your motivation 🔦", preheader: "Last seen: first week of the semester.", lines: ["we couldn't find it. We did find a lot of question papers, though."], cta: "Join the search", path: "/papers",
    poster: { id: "lost", bg: "#A97A49", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "LOST: My motivation. Last seen: first week of the semester. Answers to “bas 5 minute aur”. If found, return before the exam." } },
  { subject: "Bill aa gaya: ₹0 🧾", preheader: "GST on tension: also ₹0.", lines: ["every paper on Rewind is on the house. No tip needed."], cta: "Order another paper", path: "/papers",
    poster: { id: "bill", bg: "#FFD43B", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "A Rewind bill: previous year paper ₹0, extra paper ₹0, GST on tension ₹0. Total ₹0. Paisa rakh lo, chai pee lena." } },
  { subject: "42°, feels like the night before 🌡️", preheader: "Exam season forecast: chance of repeated questions, high.", lines: ["carry an umbrella. By umbrella we mean one old paper."], cta: "Stay prepared", path: "/papers",
    poster: { id: "hot", bg: "#FFC24A", ink: "#5B1A05", btn: "#8E2408", btnInk: "#FFFFFF", alt: "Exam season: 42°. Feels like the night before. Chance of repeated questions: high. Carry one previous year paper." } },
  { subject: "\"Kal se pakka\" 🤞", preheader: "We checked your calendar. It's all kal.", lines: ["we checked the calendar. Kal is fully booked. Aaj is free."], cta: "Aaj wala paper kholo", path: "/papers",
    poster: { id: "kal", bg: "#FFF9EC", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "“Kal se pakka.” A calendar where every day says kal, except one: aaj." } },
];

/** Which line today gets. Same for everyone, different every day, and it never repeats inside one cycle. */
export const dayIndex = (len: number, at: Date = new Date()) =>
  Math.floor((at.getTime() + 5.5 * 3600_000) / 86400_000) % len; // IST days, so the line changes at midnight in India

export const dailyLine = (at?: Date) => DAILY[dayIndex(DAILY.length, at)];
/** Which email this week gets (weeks turn on Sunday in India, the day it goes out). */
export const weeklyLine = (at: Date = new Date()) => WEEKLY[Math.floor((dayIndex(1e9, at) + 4) / 7) % WEEKLY.length];
