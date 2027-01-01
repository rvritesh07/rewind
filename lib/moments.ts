// What's going on in a student's year, so the marketing emails fit the day: festivals (a few days before each) and seasons
// (exams, results, monsoon…). An email with `season: "<id>"` only ever goes out inside that moment (lib/mailFeed). `art`: the
// drawings that belong to it and to nothing else; `what`: told to the writer (lib/mailWriter).
export type Moment = { id: string; name: string; what: string; art: string[]; dates?: string[]; from?: string; to?: string };
// shortcut: moon-calendar festivals are listed up to 2028 (officeholidays.com, sarkarijobs.com, calendarlabs.com, truecalendar.com);
// add 2029's before December 2028. A festival without a date for a year is simply skipped.
const every = (md: string) => Array.from({ length: 12 }, (_, i) => `${2027 + i}-${md}`);
export const FESTIVALS: Moment[] = [
  { id: "newyear", name: "New Year", dates: every("01-01").slice(1), art: ["w-door"], what: "New Year. Wish them a happy New Year, make fun of resolutions" },
  { id: "sankranti", name: "Sankranti", dates: every("01-14"), art: ["s-kite"], what: "Makar Sankranti, kites on every roof, til ke laddoo" },
  { id: "republic", name: "Republic Day", dates: every("01-26"), art: ["s-march"], what: "Republic Day and its parade. Proud and warm, never a joke about the country" },
  { id: "vasant", name: "Vasant Panchami", dates: ["2027-02-11", "2028-01-31"], art: ["s-books"], what: "Vasant Panchami, Saraswati Puja: books are placed for puja and nobody studies that day. Respectful" },
  { id: "eid", name: "Eid", dates: ["2027-03-10", "2028-02-27"], art: ["s-moon"], what: "Eid al-Fitr. Say Eid Mubarak to everyone celebrating, sewai, the evening off. Respectful" },
  { id: "holi", name: "Holi", dates: ["2027-03-23", "2028-03-11"], art: ["s-holi"], what: "Holi, colours, gujiya, wet notes" },
  { id: "independence", name: "Independence Day", dates: every("08-15"), art: ["s-kite"], what: "Independence Day, kites on the roof. Proud and warm, never a joke about the country" },
  { id: "rakhi", name: "Raksha Bandhan", dates: ["2027-08-17", "2028-08-05"], art: ["s-rakhi"], what: "Raksha Bandhan, brothers and sisters arguing about gifts" },
  { id: "ganesh", name: "Ganesh Chaturthi", dates: ["2027-09-04", "2028-08-23"], art: ["s-modak"], what: "Ganesh Chaturthi. Jokes only about modaks, never about the god" },
  { id: "teachers", name: "Teacher's Day", dates: every("09-05"), art: ["s-board"], what: "Teacher's Day, the teacher who says 'yeh important hai'" },
  { id: "dussehra", name: "Dussehra", dates: ["2027-10-09", "2028-09-27"], art: ["s-ravan"], what: "Dussehra, Ravan's ten heads as ten excuses" },
  { id: "diwali", name: "Diwali", dates: ["2027-10-29", "2028-10-17"], art: ["s-diya"], what: "Diwali and Diwali ki safai, old papers found behind the almirah" },
  { id: "christmas", name: "Christmas", dates: every("12-25"), art: ["s-santa"], what: "Christmas, Santa and a list of wishes about exams" },
];
export const SEASONS: Moment[] = [
  { id: "winter", name: "Winter", from: "12-05", to: "02-05", art: ["s-razai"], what: "north Indian winter, the razai, cold mornings" },
  { id: "exams", name: "Exam season", from: "01-20", to: "03-31", art: ["s-admit", "s-clock", "s-pens"], what: "board and semester exams are near or on: admit card, exam hall, extra pens. Calm, on their side" },
  { id: "cricket", name: "Cricket season", from: "03-20", to: "05-31", art: ["s-cricket"], what: "T20 cricket season" },
  { id: "summer", name: "Summer", from: "04-10", to: "06-25", art: ["s-lolly"], what: "peak summer heat, fan on full" },
  { id: "results", name: "Result season", from: "05-05", to: "07-05", art: ["s-result", "s-cap"], what: "result season. Kind: marks are one page about one day" },
  { id: "holidays", name: "Holidays", from: "05-20", to: "06-30", art: ["s-beach"], what: "summer holidays" },
  { id: "newsession", name: "New session", from: "06-25", to: "08-15", art: ["w-bag", "w-uni"], what: "a new session: new notebooks, new bags, new college" },
  { id: "monsoon", name: "Monsoon", from: "07-01", to: "09-20", art: ["s-rain"], what: "monsoon: rain, chai and pakode, wet shoes" },
];
const add = (day: string, n: number) => new Date(Date.parse(day) + n * 86400_000).toISOString().slice(0, 10);
/** The festival an email sent on `day` is for: today's, or one before the next send day (Sunday to Tuesday, Wednesday to
 *  Saturday), so the wish is never early when there's a closer day. When two are that close, the first one. */
export const festivalOn = (day: string) => { const last = add(day, new Date(day).getUTCDay() === 0 ? 2 : 3); return FESTIVALS.map((m) => ({ m, d: m.dates!.find((d) => d >= day && d <= last) })).filter((x) => x.d).sort((x, y) => x.d!.localeCompare(y.d!))[0]?.m; };
export const seasonsOn = (day: string) => SEASONS.filter((m) => { const md = day.slice(5); return m.from! <= m.to! ? md >= m.from! && md <= m.to! : md >= m.from! || md <= m.to!; });
export const momentOf = (id: string) => [...FESTIVALS, ...SEASONS].find((m) => m.id === id);
