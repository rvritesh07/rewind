// How Rewind talks when it reaches out on its own. One line per day, the same for everyone (a joke everybody got is
// shareable), rotating by the date.
//
// Two rules that keep this from ageing badly or landing wrong:
//  - Hinglish and dry wit travel; borrowed slang dates in a year. "Aaj nahi toh kab?" still reads in 2030.
//  - Students meet these during exam season. Cheeky is fine, smug is not: never imply they are behind or lazy.

import { ART, type ArtName } from "./emailArt";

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
// season: a moment (lib/moments) it belongs to, outside which it never goes out; auto: written by Rewind itself (lib/mailWriter).
export type Weekly = { id: string; on?: string; season?: string; auto?: boolean; made?: boolean; draw?: Draw; subject: string; preheader: string; lines: string[]; cta: string; path: string; poster: Poster | null };
const INK = "#16181D", drawn = (art: string, bg: string, head: string, alt: string, list?: string[]): Poster => ({ src: `/email/d/${art}.gif`, bg, ink: INK, btn: INK, btnInk: "#FFFFFF", alt, head, ...(list ? { list } : {}) });
/** A drawing from lib/emailArt with a joke under it. */
export const doodle = (art: ArtName, head: string): Poster => drawn(art, ART[art].bg, head, (ART[art] as { say?: string }).say || "");
const d = (id: string, art: ArtName, subject: string, preheader: string, head: string, line: string, cta: string, path = "/papers", season?: string): Weekly => ({ id, ...(season ? { season } : {}), subject, preheader, lines: [line], cta, path, poster: doodle(art, head) });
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
  d("newyear", "w-door", "Same you. New calendar. 📅", "We kept all your old papers. Obviously.", "Naya calendar.\nWahi hum.", "happy New Year! No resolutions from our side. Just one old paper, whenever you're ready.", "Start with one", "/papers", "newyear"),
  d("sankranti", "s-kite", "This kite has a paper tail 🪁", "Highest-flying syllabus in the mohalla.", "Patang upar.\nTension neeche.", "fly the kite first. The papers will wait on the roof, and they promise not to cut your string.", "Reel one in", "/papers", "sankranti"),
  d("republic", "s-march", "Papers on parade 🫡", "Left, right, left, question 4.", "Left. Right.\nLeft. Question 4.", "happy Republic Day. Every year's paper, marching past in perfect order. Best seat on the route, and no pass needed.", "Watch the parade", "/papers", "republic"),
  d("vasant", "s-books", "The books are off duty 🌼", "Saraswati Puja rules. We don't argue.", "Books are resting.\nDo not disturb.", "it's the one day nobody can ask why you aren't studying. Enjoy it. We'll keep a paper ready for the day after.", "Keep one for later", "/papers", "vasant"),
  d("eid", "s-moon", "The moon made it on time 🌙", "The whole mohalla was on the roof for it.", "Chand nikla.\nSyllabus can wait.", "Eid Mubarak if you're celebrating. Take the evening off. The papers will still be here after the sewai.", "Save one for after", "/papers", "eid"),
  d("holi", "s-holi", "Rang lagao, paper bachao 🎨", "One thing in the house must stay dry.", "Colour everyone.\nSpare the paper.", "notes left on the roof don't survive Holi. The ones on Rewind do. Go play, and keep the gujiya away from the phone.", "Open a dry one", "/papers", "holi"),
  d("independence", "s-kite", "Go find a roof and a kite 🪁", "Independence Day weekend rules.", "Udaan pehle.\nSyllabus baad mein.", "happy Independence Day. The papers aren't going anywhere, and they've never once asked where you were.", "See you after the kites", "/papers", "independence"),
  d("rakhi", "s-rakhi", "Rakhi gift, budget edition 🎁", "It costs ₹0 and they'll never forgive you.", "Rakhi: tied.\nGift: negotiable.", "if the budget is tight, send your sibling an old question paper. It's free, it's useful, and you'll hear about it for years.", "Pick their gift", "/papers", "rakhi"),
  d("ganesh", "s-modak", "The last modak wants a word", "It has seen how you look at it.", "Pick me.\nPick me.", "there's always one left, because everyone is too polite. Old question papers are the opposite: take as many as you like.", "Take two", "/papers", "ganesh"),
  d("teachers", "s-board", "\"Yeh exam mein aayega\" 📌", "Circled twice. Underlined once. Looked right at you.", "\"Yeh important hai.\"\nHe meant it.", "the topic your teacher circled twice is often sitting in an old paper too. Go check, then go say thank you.", "Check the circles", "/papers", "teachers"),
  d("dussehra", "s-ravan", "Ten heads, ten excuses 🏹", "Head number six has a wedding to attend.", "Das sir.\nDas bahane.", "kal se, mood nahi hai, network slow hai... you only have to defeat one of them. One old paper should do it.", "Defeat one", "/papers", "dussehra"),
  d("diwali", "s-diya", "Safai mein kuch mila? 🪔", "Behind the almirah: one question paper from 2019.", "Diwali ki safai.\nPurane papers?", "if the cleaning turned up an old question paper, don't let it go with the raddi. One photo, and it lights up some junior's exam.", "Save it from the raddi", "/upload", "diwali"),
  d("christmas", "s-santa", "Santa read your list 🎅", "He got to \"marks\" and sat down for a minute.", "You asked for marks.\nHe brought papers.", "he says it's the same gift, some assembly required.", "Unwrap one", "/papers", "christmas"),
  d("razai", "s-razai", "5 more minutes, it's winter 🥶", "The razai has a point.", "One hand out.\nThat's enough.", "you don't have to leave the razai. One hand, one phone, one old paper. The rest of you can stay warm.", "Open it from bed", "/papers", "winter"),
  d("admit", "s-admit", "Your admit card is nervous too", "It has seen the photo you gave them.", "It has your photo.\nIt has concerns.", "take a printout, take two pens, and take one look at last year's paper, so nothing in that hall is a complete stranger.", "One last look", "/papers", "exams"),
  d("clock", "s-clock", "The wall clock is smiling 🕙", "It's the only one in the hall who is.", "Three hours.\nOr ten minutes.", "exam time runs strangely. Practise with it once: one old paper, one timer, no invigilator walking behind you.", "Start the timer", "/papers", "exams"),
  d("pens", "s-pens", "Two pens, and the third one 🖊️", "The third is for that friend. You know who.", "Pen 1, pen 2.\nPen 3: not yours.", "every class has someone who arrives with nothing but confidence. Bring them a pen. Bring yourself a look at last year's paper.", "Pack the paper", "/papers", "exams"),
  d("cricket", "s-cricket", "Question 7 is bowling 🏏", "Same run-up, same line, every year.", "Same bowler.\nSame delivery.", "old papers are match footage. Watch a little before you walk out to bat.", "Watch the footage", "/papers", "cricket"),
  d("lolly", "s-lolly", "Melting. Will reply later. 🍦", "42 degrees and the fan is only pretending.", "Too hot to think.\nReading is fine.", "nobody solves a paper in this heat. Lie under the fan and just read one. That counts.", "Read under the fan", "/papers", "summer"),
  d("result", "s-result", "You can look now 🙈", "Through one finger first. We understand.", "Result day.\nOne eye only.", "however it went, it's one page about one day. The papers are here whenever you want the next try, and so is the chai.", "Whenever you're ready", "/papers", "results"),
  d("cap", "s-cap", "Done with your papers? 🎓", "They have one more job to do.", "Your exams: over.\nTheirs: next.", "before your question papers go to the raddiwala, let a junior have them. One photo each, and your name stays on them.", "Hand them down", "/upload", "results"),
  d("beach", "s-beach", "This paper is on leave 🏖️", "Out of office. Will reply in July.", "Out of office.\nBack in July.", "if your exams are over, close this and go sleep. If they aren't, this one says it can come back early for you.", "Call it back", "/papers", "holidays"),
  d("bag", "w-bag", "The bag is hungry again 🎒", "It's a new session and it remembers you.", "New session.\nOld appetite.", "so far it has eaten two pens, a tiffin lid and one ID card. Feed it a question paper before it looks at you.", "Feed the bag", "/papers", "newsession"),
  d("uni", "w-uni", "Page 1 handwriting ✨", "By page 6 it's a secret language.", "New notebook.\nBest handwriting.", "everything is neat in the first week. Save one old paper now, while you can still find your notebook.", "Save one early", "/papers", "newsession"),
  d("rain", "s-rain", "Chhata hai? Paper hai? ☔", "Only one of these keeps you dry.", "Baarish ka\nofficial plan.", "chai, pakode, a window seat, and one old paper on the phone. The pakode are compulsory, the paper is only a suggestion.", "Add the paper", "/papers", "monsoon"),
  d("cooker", "s-cooker", "The cooker is nervous 😬", "Third seeti, and nobody is checking on it.", "Pressure: high.\nSeeti: loading.", "some weeks, you're the cooker. Let a little steam out: read one old paper, skip the hard questions, have dinner.", "Let some steam out"),
  d("boom", "w-boom", "Skip a question. Watch it come back.", "It has a return ticket.", "You skipped it.\nIt came back.", "some questions do this every few years. Old papers show you which ones, so at least you see them coming.", "Catch one early"),
  d("samosa", "s-samosa", "Group study: minutes of the meeting", "Item 1: samosa. Item 2: see item 1.", "Group study.\nAgenda: samosa.", "finish the agenda first. Then one old paper between four people: one reads, one solves, two argue. That's revision.", "Bring a paper"),
  d("window", "s-train", "Window seat, no network 🚂", "It left before the second tunnel.", "Train: on time.\nNetwork: gone.", "save a paper before you reach the station. It opens without internet, and you'll look very serious to the uncle opposite.", "Save one for the trip"),
  d("rub", "w-rub", "Someone already solved this one", "In pen. Confidently. Wrongly.", "Solved in pen.\nBy a stranger.", "some old scans come with a student's own ticks on them. Don't trust the stranger. Ask Revi to explain the question instead.", "Ask Revi"),
  d("reel", "s-phone", "\"Bas ek aur reel\" 📱", "It has been saying that since 9 pm.", "\"Bas ek aur reel.\"\nIt lies.", "trick it. Open an old paper on the same phone. Same scrolling, and this one has an end.", "Scroll this instead"),
  d("snap", "w-snap", "Say cheese, question paper 📸", "It has been waiting in that file for a year.", "Full page.\nNo thumb, please.", "the question paper in your file could be the one someone is searching for tonight. One clear photo, and it's up with your name on it.", "Take its photo", "/upload"),
  d("auto", "s-auto", "Bhaiya, Unit 5 chaloge? 🛺", "\"Udhar se khaali aana padta hai.\"", "\"Unit 5 chaloge?\"\n\"Double lagega.\"", "some units are like that. Old papers show you which roads everyone actually takes.", "Take the short road"),
  d("cat", "s-cat", "The cat has taken your notes 🐈", "You may negotiate. You will lose.", "Notes: occupied.\nBy management.", "never wake a sleeping cat. Read a paper on your phone instead. It has very few cats on it.", "Use the phone"),
  d("tapri", "w-kettle", "Tapri University, open till late ☕", "Whoever opens the paper, explains it.", "Tapri University.\nAdmission open.", "half of what you know was explained to you over chai. Take an old paper along next time and ask the loud one.", "Take one along"),
  d("mountain", "s-mountain", "Mount Syllabus, base camp ⛰️", "Weather clear. Snacks packed.", "Nobody climbs it\nin one night.", "they go camp to camp. One old paper is a camp: sit down, look around, and see how far the top really is.", "Reach one camp"),
  d("maker", "w-maker", "Someone at Rewind is still awake", "Adding papers. Slightly too much chai.", "New papers.\nSame headphones.", "this is Ritesh. I build Rewind on my own, mostly at night. If your subject still has gaps, tell me and I'll go looking.", "Tell me what's missing", "/request"),
  d("alarm", "s-alarm", "5:00 am was very confident ⏰", "It hasn't met you properly yet.", "Alarm: 5:00 am.\nYou: 5:00 pm.", "we've all set one. If 5 am doesn't happen, 5 pm works too. The paper doesn't check the time.", "Go with 5 pm"),
  d("nok", "w-pencil", "The pencil gave up first ✏️", "Mid-sentence. No notice period.", "Nok tooti.\nHimmat nahi.", "sharpen it, breathe, next question. That's most of exam technique, and old papers are where you practise it for free.", "Next question"),
  d("juniors", "w-juniors", "You were a junior once", "Somebody shared their notes with you too.", "Every senior was\na junior once.", "somebody below you is looking for the paper you already gave. Pass it down. It takes one photo.", "Pass it down", "/upload"),
  d("brain", "s-brain", "One rep. That's the workout 🧠", "The brain has paid for the full year.", "Leg day: skipped.\nBrain day: 1 rep.", "one old paper, three questions, done. No mirror selfie needed, but we won't stop you.", "Do one rep"),
  d("biscuit", "w-chai", "A biscuit was lost today ☕", "It fell in. Take your time.", "Biscuit down.\nStay calm.", "some losses need a minute. When you've recovered, there's an old paper here that goes well with the second half of the glass.", "With the second half"),
  d("oldletter", "w-mail", "A letter from your exam ✉️", "\"Dear student, same questions as usual.\"", "\"Dear student,\nsee you soon.\"", "it writes every year, in the same handwriting. The old letters are all here, if you want to know its style.", "Read the old letters"),
  d("zero", "w-crown", "The crown is free again 👑", "The leaderboard goes back to zero every month.", "Leaderboard: zero.\nCrown: empty.", "nobody gets a head start. Share the papers you have and see where you land.", "See who's ahead", "/leaderboard"),
  d("drop", "w-chute", "Special delivery, no rider 🪂", "Tell us what's missing. We go looking.", "Missing paper?\nLook up.", "tell us the board, subject and year. We search, and we write back even if we come home empty-handed.", "Request a drop", "/request"),
  d("candle", "s-candle", "This candle has seen things 🕯️", "Mostly Unit 5. Some crying.", "It has seen Unit 5.\nIt stayed.", "every candle in a student's house knows a bit of chemistry by now. Save a paper while the light is on, read it when it isn't.", "Save one now"),
  d("walking", "w-seek", "We walked in circles for you 🔎", "Board, subject, year. That's all we need.", "Board. Subject. Year.\nThat's the map.", "type any of the three in the search and it does the walking. You can sit.", "Send it looking"),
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
