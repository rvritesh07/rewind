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

/** The ready-made weekly emails (Admin → Emails; order and the admin's own in lib/mailFeed): a poster that is the joke,
 *  one line and one button. Each has its own look, so two weeks never feel like the same template; no poster is a plain
 *  message instead. `made`: written by an admin, so the student's name isn't put in front of its line. `alt` carries the joke for inboxes that hide pictures. Nothing here may depend on a student's courses
 *  or on what was uploaded: it has to be true for everyone. */
// head: the joke as real words under a drawing (lines split by a newline); list: a small ticked list under it, its heading first
export type Poster = { src: string; bg: string; ink: string; btn: string; btnInk: string; alt: string; head?: string; list?: string[] };
/** The words and style a poster was drawn from, kept so it can be edited (components/admin/posterDraw). */
export type Draw = { style: string; big: string; small: string };
/** on: goes out by itself that morning (YYYY-MM-DD), to everyone, instead of waiting in the queue. */
export type Weekly = { id: string; on?: string; made?: boolean; draw?: Draw; subject: string; preheader: string; lines: string[]; cta: string; path: string; poster: Poster | null };
const INK = "#16181D", drawn = (art: string, bg: string, head: string, alt: string, list?: string[]): Poster => ({ src: `/email/d/${art}.gif`, bg, ink: INK, btn: INK, btnInk: "#FFFFFF", alt, head, ...(list ? { list } : {}) });
export const WEEKLY: Weekly[] = [
  { id: "newyear-2027", on: "2027-01-01", subject: "Naya saal, purane papers 🎉", preheader: "Everyone's selling you a new you today. We just have old papers.", lines: ["happy New Year! May your pen never stop, may your guesses be right, and may the one chapter you skipped stay out of the paper.", "Everyone will hand you a long list today. Ours fits on a sticky note."], cta: "Open the first paper of 2027", path: "/papers",
    poster: drawn("w-party", "#FFC93C", "Naya saal.\nPurane papers.", "2027! A question paper in a party hat, blowing a party horn.", ["Resolutions for 2027", "Open one old paper", "That's it. That's the list."]) },
  { id: "network", subject: "Network gaya? Papers nahi gaye 📶", preheader: "Save one, and it opens without internet.", lines: ["save a paper once and it opens on the train, in the hostel basement, and in that one corner of the classroom."], cta: "Save one for later", path: "/papers",
    poster: drawn("w-signal", "#BFE0FA", "Network gaya?\nPapers nahi gaye.", "Someone chasing the internet signal with a butterfly net.") },
  { id: "revi", subject: "Question 5 is being rude 🤖", preheader: "Revi speaks its language.", lines: ["open any paper and ask Revi. It explains one step at a time, and it has never once sighed at anyone."], cta: "Ask Revi", path: "/papers",
    poster: drawn("w-robot", "#C9EBD3", "Samajh nahi aaya?\nRobot se poochh lo.", "A robot lifts its box off: there's a student inside.") },
  { id: "ghost", subject: "Boo. It's question 12 👻", preheader: "Every batch skips it. It keeps coming back.", lines: ["every batch skips it, and every few years it floats back into the exam hall. Best to meet it in daylight."], cta: "Meet the ghosts", path: "/papers",
    poster: drawn("w-ghost", "#F6C9B8", "The ghost of\nquestion 12.", "The ghost of an exam page, floating.") },
  { id: "drawer", subject: "Check your bottom drawer", preheader: "There's an old question paper in it. We both know.", lines: ["that old question paper under your files? Some junior is searching for it right now. One photo and it's theirs."], cta: "Send it flying", path: "/upload",
    poster: drawn("w-plane", "#FFE07A", "Your old paper is\nsomeone's miracle.", "A paper plane pulling at its string, ready to fly.") },
  { id: "dog", subject: "The dog ate the homework 🐶", preheader: "He left the question papers. Good boy.", lines: ["he left the question papers, though. All 30,000 of them. Good boy."], cta: "Pet the dog, open a paper", path: "/papers",
    poster: drawn("w-dog", "#F7D9A8", "Homework? Gone.\nPapers? All here.", "A very pleased dog, chewing a page.") },
  { id: "eleven", subject: "11:47 pm, exam tomorrow", preheader: "Breathe. One paper, then sleep.", lines: ["if that's ever you: breathe. One old paper, just read the questions, then sleep. Sleep is also syllabus."], cta: "Just one, then bed", path: "/papers",
    poster: drawn("w-night", "#B9D3EE", "Breathe.\nOne paper, then sleep.", "A student at a desk at midnight, books on both sides.") },
  { id: "aim", subject: "Don't study everything 🎯", preheader: "Study what they actually ask.", lines: ["the syllabus is the whole wall. Old papers show you where the bullseye is."], cta: "Take aim", path: "/papers",
    poster: drawn("w-target", "#FFB59E", "Don't study everything.\nStudy what they ask.", "An arrow in the middle of a target.") },
  { id: "ask", subject: "Can't find your paper? Tell us 🧲", preheader: "We go looking, and write back either way.", lines: ["tell us the board, subject and year. We go looking, and we write back either way."], cta: "Ask for a paper", path: "/request",
    poster: drawn("w-magnet", "#CDEBC2", "Missing a paper?\nWe'll pull it out.", "A magnet pulling question papers in.") },
  { id: "kal", subject: "\"Kal se pakka\" 🤞", preheader: "We checked your calendar. It's all kal.", lines: ["we checked the calendar. Kal is fully booked. Aaj is free."], cta: "Aaj wala paper kholo", path: "/papers",
    poster: { src: "/email/w/kal.jpg", bg: "#FFF9EC", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "“Kal se pakka.” A calendar where every day says kal, except one: aaj." } },
  { id: "film", subject: "It came in 2019. It's coming back 🎬", preheader: "Question 7. In exam halls soon.", lines: ["don't meet it for the first time in the exam hall."], cta: "Watch the trailer", path: "/papers",
    poster: { src: "/email/w/film.jpg", bg: "#1B0605", ink: "#FBEBD0", btn: "#E2452F", btnInk: "#FFFFFF", alt: "QUESTION 7. It came in 2019. It came in 2022. This year, it remembers you. In exam halls soon." } },
  { id: "train", subject: "Yatrigan kripya dhyan dein 🚂", preheader: "Exam Rajdhani is running on time. Sadly.", lines: ["platform pe khade mat raho. Ek paper pakad lo."], cta: "Board the train", path: "/papers",
    poster: { src: "/email/w/train.jpg", bg: "#0B0B0C", ink: "#FFFFFF", btn: "#FFA61A", btnInk: "#16181D", alt: "Platform no. 1. Syllabus Express: late by 3 months. Revision Passenger: cancelled. Motivation Mail: not yet started. Exam Rajdhani: right time." } },
  { id: "score", subject: "Yet to bat 🏏", preheader: "Syllabus: 312/4. You: padding up.", lines: ["one paper this evening and you're off the mark."], cta: "Go in to bat", path: "/papers",
    poster: { src: "/email/w/score.jpg", bg: "#0F3D2A", ink: "#F4F1E4", btn: "#FFD43B", btnInk: "#16181D", alt: "Aaj ka match. Syllabus: 312/4. You: yet to bat. Need 1 paper from 1 evening." } },
  { id: "letter", subject: "Dear Syllabus, we need to talk 💌", preheader: "It's not you. It's me.", lines: ["some relationships deserve a second chance."], cta: "Start slow, one paper", path: "/papers",
    poster: { src: "/email/w/letter.jpg", bg: "#F7D9D3", ink: "#3A1712", btn: "#C6362B", btnInk: "#FFFFFF", alt: "Dear Syllabus, it's not you, it's me. I kept your PDF for 4 months. Unopened. Can we start slow? One paper, this evening? Yours hopefully, a student." } },
  { id: "bill", subject: "Bill aa gaya: ₹0 🧾", preheader: "GST on tension: also ₹0.", lines: ["every paper on Rewind is on the house. No tip needed."], cta: "Order another paper", path: "/papers",
    poster: { src: "/email/w/bill.jpg", bg: "#FFD43B", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "A Rewind bill: previous year paper ₹0, extra paper ₹0, GST on tension ₹0. Total ₹0. Paisa rakh lo, chai pee lena." } },
  { id: "noodle", subject: "2 minute mein kya kya ho sakta hai 🍜", preheader: "Noodles: yes. Syllabus: no.", lines: ["jab tak paani ubal raha hai, ek paper dekh lo."], cta: "Paani chadha diya", path: "/papers",
    poster: { src: "/email/w/noodle.jpg", bg: "#E8391F", ink: "#FFF4DC", btn: "#FFD43B", btnInk: "#16181D", alt: "Noodles: 2 minute. Syllabus: not 2 minute." } },
  { id: "lost", subject: "LOST: your motivation 🔦", preheader: "Last seen: first week of the semester.", lines: ["we couldn't find it. We did find a lot of question papers, though."], cta: "Join the search", path: "/papers",
    poster: { src: "/email/w/lost.jpg", bg: "#A97A49", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF", alt: "LOST: My motivation. Last seen: first week of the semester. Answers to “bas 5 minute aur”. If found, return before the exam." } },
  { id: "rashi", subject: "Aaj ka rashifal: students ke liye 🔮", preheader: "Lucky number: 2019 ka paper.", lines: ["your stars say open one paper. We just work here."], cta: "Kismat kholo", path: "/papers",
    poster: { src: "/email/w/rashi.jpg", bg: "#7A2418", ink: "#FBE3B8", btn: "#E8B65A", btnInk: "#3A0F08", alt: "Aaj ka rashifal. Lucky number: 2019 ka paper. Lucky colour: blue pen. Shubh samay: abhi. Avoid: bas ek reel." } },
  { id: "chat", subject: "ek baat bolni thi", preheader: "Not a sale. Not an OTP.", lines: ["ek baat bolni thi 👋", "tumhare seniors ne poore exam season ke papers yahan chhod diye hain. free mein.", "bas itna hi. ab reel dekh lo, ya ek paper."], cta: "ek paper dekh lete hain →", path: "/papers", poster: null },
  { id: "rx", subject: "Dr. Rewind has seen your reports 🩺", preheader: "1 old paper, twice a week, after dinner.", lines: ["the reports are fine. You just need a paper."], cta: "Take one now", path: "/papers",
    poster: { src: "/email/w/rx.jpg", bg: "#DDF3EC", ink: "#0D3B32", btn: "#0D3B32", btnInk: "#FFFFFF", alt: "Dr. Rewind prescribes: one old question paper, twice a week, after dinner. Reels: strictly avoid. Side effects: confidence." } },
  { id: "hot", subject: "42°, feels like the night before 🌡️", preheader: "Exam season forecast: chance of repeated questions, high.", lines: ["carry an umbrella. By umbrella we mean one old paper."], cta: "Stay prepared", path: "/papers",
    poster: { src: "/email/w/hot.jpg", bg: "#FFC24A", ink: "#5B1A05", btn: "#8E2408", btnInk: "#FFFFFF", alt: "Exam season: 42°. Feels like the night before. Chance of repeated questions: high. Carry one previous year paper." } },
];

/** Which line today gets. Same for everyone, different every day, and it never repeats inside one cycle. */
export const dayIndex = (len: number, at: Date = new Date()) =>
  Math.floor((at.getTime() + 5.5 * 3600_000) / 86400_000) % len; // IST days, so the line changes at midnight in India

export const dailyLine = (at?: Date) => DAILY[dayIndex(DAILY.length, at)];
