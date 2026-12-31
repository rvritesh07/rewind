import { test } from "node:test";
import assert from "node:assert/strict";
import { daily } from "../workers/data/src/daily";
import { DAILY, WEEKLY } from "../lib/voice";
import { IDEAS } from "../components/admin/mailIdeas";
import { STYLES } from "../components/admin/posterDraw";
import { allMails, dated, cleanMail, EMPTY, keep, markSent, pick, plan, runDay, sendDays } from "../lib/mailFeed";
import { existsSync } from "node:fs";
import { renderEmail, renderText, weekly } from "../lib/emailTemplates";

test("every ready-made email has its picture, a link, an unsubscribe and a text copy, and stops for people who unsubscribed", () => {
  assert.equal(new Set(WEEKLY.map((w) => w.id)).size, WEEKLY.length);
  for (const w of WEEKLY) for (const name of ["Ritesh Kumar", null]) {
    const e = weekly(w, { name }), html = renderEmail(e, "https://x.test", "https://x.test/u"), text = renderText(e, "https://x.test/u");
    assert.equal(e.kind, "update"); // "essential" would keep mailing people who opted out
    if (w.poster) assert.ok(existsSync(new URL(`../public${w.poster.src}`, import.meta.url)), w.id);
    for (const t of [html, text]) { assert.ok(t.includes("https://x.test/u") && t.includes(w.path)); assert.ok(!/undefined|\bnull\b/.test(t)); assert.equal(t.includes("Ritesh,"), !!name); }
  }
});
test("the feed: the admin's own first, a pinned one before that, a deleted one never, and one run per day", () => {
  const mine = { ...WEEKLY.find((w) => w.id === "cooker")!, id: "m-1", made: true }, day = "2027-02-21";
  assert.equal(pick({ ...EMPTY, made: [mine] }, day)!.id, "m-1");
  assert.equal(pick({ ...EMPTY, made: [mine], next: "bill" }, day)!.id, "bill");
  assert.equal(markSent({ ...EMPTY, next: "bill" }, "bill", day).next, undefined);
  assert.ok(!plan({ ...EMPTY, gone: ["bill"] }, sendDays(80)).some((w) => w.id === "bill")); assert.equal(pick({ ...EMPTY, gone: ["bill"] }, day, "bill"), undefined);
  assert.equal(pick({ ...EMPTY, gone: WEEKLY.map((w) => w.id) }, day), undefined);
  assert.equal(pick(markSent(EMPTY, "lost", day), day)!.id, "lost"); // a second run that day carries on with the same one
});
test("two years of sends: every festival gets its own, nothing out of season, no email twice in 300 days, no drawing twice in twelve", async () => {
  const { nextJob } = await import("../lib/mailWriter"); const { festivalOn, momentOf, seasonsOn } = await import("../lib/moments"); const { artOf, keep } = await import("../lib/mailFeed"); const { doodle } = await import("../lib/voice");
  let s = EMPTY, wrote = 0; const log: { day: string; w: ReturnType<typeof plan>[0] }[] = [], from = Date.UTC(2027, 0, 1, 12);
  for (let d = 0; d < 700; d++) {
    const at = new Date(from + d * 86400_000 - 3600_000), day = at.toISOString().slice(0, 10); // an hour before that day's send
    const j = nextJob(s, at); if (j) { wrote++; s = keep(s, { id: `a-${day}`, auto: true, made: true, ...(j.moment ? { season: j.moment.id } : {}), subject: `s${d}`, preheader: "", lines: ["x"], cta: "x", path: "/", poster: doodle(j.art, `h${d}`) }); }
    if (![0, 3].includes(at.getUTCDay())) continue;
    const w = pick(s, day)!; assert.ok(!s.sent[w.id] || Date.parse(day) - Date.parse(s.sent[w.id]) >= 300 * 86400_000, `${day} ${w.id} again`);
    if (w.season) assert.ok(festivalOn(day)?.id === w.season || seasonsOn(day).some((m) => m.id === w.season), `${day} ${w.id}`);
    const f = festivalOn(day); if (f) assert.ok([...log.slice(-2).map((x) => x.w), w].some((x) => x.season === f.id), `${day} missed ${f.id}`);
    const near = log.slice(-12).find((x) => artOf(x.w) === artOf(w)); if (near) assert.ok(w.season && !momentOf(w.season)!.from, `${day} ${artOf(w)} also on ${near.day}`); // only a festival may
    log.push({ day, w }); s = markSent(s, w.id, day);
  }
  assert.ok(log.length >= 199 && wrote > 10, `${log.length} sent, ${wrote} written`);
  if (process.env.SHOW) for (const x of log) console.log(x.day, x.w.id, x.w.season || "", artOf(x.w));
});
test("an email Rewind wrote itself is held back when it breaks a rule or repeats a joke", async () => {
  const { passing } = await import("../lib/mailRule");
  const ok = { subject: "It's just a person going beep", preheader: "The suit is heavy. The student is over it.", head: "Not a robot.\nJust tired.", line: "The robot sounds are coming from someone who has been at the desk since lunch. One old paper, then let the suit sit down.", cta: "Let the suit sit" };
  assert.equal(passing([ok], []).length, 1); assert.equal(passing([{ ...ok, head: "Not a robot.\\nJust tired." }], [])[0].head, ok.head);
  assert.equal(passing([ok], ["It’s just a person going beep"]).length + passing([ok], ["not a robot. just tired"]).length, 0);
  for (const b of [{ subject: "Ace your exams" }, { head: "One line" }, { line: "Short." }, { preheader: "Only ₹29 for you" }, { line: `${ok.line} See https://x.y` }, { cta: "Don't be lazy" }, { subject: "Wow 🤖🤖 look" }, { line: "The 2019 paper is waiting for you, and it remembers everything you said." }]) assert.equal(passing([{ ...ok, ...b }], []).length, 0, JSON.stringify(b));
  assert.deepEqual(passing("nonsense", []), []);
});
test("the feed's dates are Sundays and Wednesdays in India, and that evening moves to the next", () => {
  assert.deepEqual(sendDays(3, new Date("2026-12-31T16:00:00Z")), ["2027-01-03", "2027-01-06", "2027-01-10"]);
  assert.equal(sendDays(1, new Date("2026-12-27T11:59:00Z"))[0], "2026-12-27");
  assert.equal(sendDays(1, new Date("2026-12-27T12:00:00Z"))[0], "2026-12-30");
});
test("an email with its own day never waits in the queue, is found on that day, and is gone after it or when deleted", () => {
  const ny = WEEKLY.find((w) => w.on === "2027-01-01")!;
  assert.ok(!plan(EMPTY, sendDays(80)).some((w) => w.on)); assert.equal(dated(EMPTY, "2027-01-01")[0].id, ny.id); assert.equal(pick(EMPTY, "2027-01-01", ny.id)!.id, ny.id);
  assert.equal(dated(EMPTY, "2027-01-02").length, 0); assert.equal(dated({ ...EMPTY, gone: [ny.id] }, "2027-01-01").length, 0);
  const m = cleanMail({ subject: "New", line: "One", cta: "Go", path: "/", head: "A\nB" }, ny.id, ny) as typeof ny; assert.deepEqual([m.on, m.poster!.head, m.poster!.list], [ny.on, "A\nB", ny.poster!.list]);
});
test("an admin's own email is checked: only our pictures, plain colours and links to Rewind", () => {
  const ok = { subject: "Hi", line: "One line", cta: "Go", path: "/upload", pic: "r2/notify/0a1b2c3d-0000-4000-8000-000000000000.jpg", bg: "#FFFFFF", ink: "#111111", btn: "#111111", btnInk: "#FFFFFF" };
  const m = cleanMail(ok, "m-1"); assert.ok(typeof m !== "string" && m.path === "/upload" && m.poster!.src.startsWith("/api/push/image?p="));
  assert.ok(renderEmail(weekly({ ...(m as typeof WEEKLY[0]), subject: "<script>", lines: ["<img>"] }, { name: "X" })).indexOf("<script>") < 0);
  for (const b of [{ pic: "https://evil.test/x.jpg" }, { bg: 'red;"' }, { path: "https://evil.test/" }, { path: "https://rewindpyq.com.evil.test/" }, { subject: " " }]) assert.equal(typeof cleanMail({ ...ok, ...b }, "m-1"), "string", JSON.stringify(b));
});

test("editing keeps an email's place, its poster when that didn't change, and takes over a ready-made one", () => {
  const old = WEEKLY[1], b = { subject: "New subject", line: "One\nTwo", cta: "Go", path: "/" };
  const m = cleanMail(b, old.id, old) as typeof old; assert.deepEqual([m.id, m.poster, m.lines], [old.id, old.poster, ["One", "Two"]]);
  let s = keep(EMPTY, m); assert.equal(allMails(s).length, WEEKLY.length); assert.equal(allMails(s)[1].subject, "New subject"); 
  s = keep(s, { ...m, subject: "Again" }); assert.equal(s.made.length, 1); assert.equal(allMails(s)[1].subject, "Again");
  assert.equal(typeof cleanMail(b, "m-1"), "string"); // a new one can't come without a picture
});
test("every ready-written idea can be saved as it is, in a style that exists, and none repeats", () => {
  assert.equal(new Set(IDEAS.map((x) => x.subject)).size, IDEAS.length);
  for (const x of IDEAS) {
    assert.ok(STYLES.some((k) => k.id === x.style), x.style); assert.ok(x.big.length <= 90 && x.small.length <= 240 && x.subject.length <= 80 && x.cta.length <= 30 && x.line.length <= 160, x.subject);
    if (x.style === "pie") assert.equal(x.small.split("\n").reduce((a, l) => a + Number(l.match(/\d+$/)![0]), 0), 100, x.big);
  }
});

test("the daily notification fits a phone and changes every day for three weeks", () => {
  assert.ok(DAILY.length >= 21);
  assert.equal(new Set(DAILY.map((m) => m.title + m.body)).size, DAILY.length);
  for (const m of DAILY) { assert.ok(m.title.length <= 34, m.title); assert.ok(m.body.length <= 96, m.body); }
});

// the timer's side (workers/data/src/daily.ts), with a stand-in for the one database row it keeps
const fake = () => { let v: string | null = null; return { db: { prepare: (sql: string) => ({ first: async () => (v ? { v } : null), bind: (x: string) => ({ run: async () => { if (sql.startsWith("INSERT")) v = x; } }) }) } as never, last: () => JSON.parse(v!) }; };
const reply = (b: unknown, status = 200) => async () => new Response(typeof b === "string" ? b : JSON.stringify(b), { status });
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 22, h, m));

test("the daily run goes once, and not before 5.30pm in India", async () => {
  const f = fake(); let n = 0; const call = async () => { n++; return reply({ push: { students: 9, reached: 9 }, email: {} })(); };
  await daily(f.db, call, at(11, 55)); assert.equal(n, 0);
  await daily(f.db, call, at(12)); await daily(f.db, call, at(12, 5)); assert.equal(n, 1);
  assert.equal(f.last().ok, true);
});
test("the morning run has its own hour and its own record", async () => {
  const f = fake(); let n = 0; const call = async () => { n++; return reply({ push: { students: 0 }, email: { sent: 540 } })(); };
  for (const h of [2, 3, 4, 12]) await daily(f.db, call, at(h), async () => {}, true);
  assert.equal(n, 1); assert.equal(f.last().ok, true);
});
test("a blocked or failed run is tried again, tells Ritesh once, and stops at six", async () => {
  for (const call of [reply("<html>Just a moment</html>", 403), reply({ push: { error: "x" } }), reply({ push: { students: 9, reached: 0 } })]) {
    const f = fake(); let told = 0, n = 0;
    for (let m = 0; m < 55; m += 5) await daily(f.db, () => { n++; return call(); }, at(12, m), async () => { told++; });
    assert.deepEqual([n, told, f.last().ok], [6, 1, false]);
  }
});
test("the same email within three days carries on with the run; later, or another one, starts fresh", () => {
  const s = markSent(EMPTY, "lost", "2026-12-27");
  assert.equal(runDay(s, "lost", "2026-12-28"), "2026-12-27"); assert.equal(runDay(s, "bill", "2026-12-28"), "2026-12-28"); assert.equal(runDay(s, "lost", "2027-01-03"), "2027-01-03");
  assert.equal(markSent(s, "lost", "2026-12-28").run!.day, "2026-12-27");
});
