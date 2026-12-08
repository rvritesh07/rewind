// The daily Instagram post's pick (scripts/social/plan.mjs): each kind comes up as often as the week says, and each
// pool is shown in turn, so no item repeats before the whole pool has had its day. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error: a plain script of the Instagram job, which has no types
import { plan, istDay, guide, storyAt } from "../scripts/social/plan.mjs";

const week = ["paper", "type", "ask", "photo", "shelf", "feature", "asked"];
const day = (i: number) => new Date(Date.UTC(2026, 11, 8) + i * 864e5).toISOString().slice(0, 10);

test("a kind's items come up in turn, without gaps or repeats", () => {
  const seen: Record<string, number[]> = {};
  for (let i = 0; i < 70; i++) { const { kind, k } = plan(day(i), week); (seen[kind] ||= []).push(k); }
  assert.equal(seen.photo.length, 10); assert.equal(seen.asked.length, 10);
  for (const ks of Object.values(seen)) ks.slice(1).forEach((k, i) => assert.equal(k, ks[i] + 1));
});

test("the publish day is India's date", () => {
  assert.equal(istDay("2026-12-08T19:00:00Z"), "2026-12-09"); // 00:30 in India
  assert.equal(istDay("2026-12-08T14:00:00Z"), "2026-12-08");
});

test("the story goes out at 9 am in India, at least half an hour after the job", () => {
  assert.equal(storyAt(Date.parse("2026-12-08T12:45:00Z")), "2026-12-09T03:30:00.000Z"); // the evening job: tomorrow morning
  assert.equal(storyAt(Date.parse("2026-12-09T02:37:00Z")), "2026-12-09T03:30:00.000Z"); // a late job: still this morning
  assert.equal(storyAt(Date.parse("2026-12-09T03:10:00Z")), "2026-12-10T03:30:00.000Z"); // too close: the next day
});

test("a guide's repeated questions: English and Hindi apart, each year once", () => {
  const q = (p: string, ys: string) => `<li><p>${p}</p><div class="gd-meta"><span class="gd-n">Asked <!-- -->in 2 years</span>${ys}</div></li>`;
  const a = (y: string) => `<a href="/paper/x#q1-0">${y} · Semester 1</a>`;
  const html = `<h1>Childhood &amp; Growing Up (KU B.Ed): questions asked again and again, 2015–2022</h1><ul class="info-stats"><li><b>8</b><span>papers read</span></li><li><b>16</b><span>repeated questions</span></li></ul><ol class="gd-rep">${
    q("Define Creativity ? / सृजनशीलता को परिभाषित करें ।", a("2019") + a("2016") + a("2019"))}${q("Explain play.", a("2018") + a("2015"))}${q("What is growth? विकास क्या है?", a("2021") + a("2017"))}${q("Discuss NCF 2005. NCF 2005 की चर्चा कीजिए।", a("2019") + a("2016"))}${q("Write short notes on any two of the following:", a("2019") + a("2016"))}${q("Asked once.", a("2020"))}</ol>`;
  const g = guide(html);
  assert.deepEqual([g.subject, g.body, g.from, g.to, g.papers, g.total], ["Childhood & Growing Up", "KU B.Ed", 2015, 2022, 8, 16]);
  assert.deepEqual(g.qs[0], { en: "Define Creativity?", hi: "सृजनशीलता को परिभाषित करें ।", years: [2016, 2019] });
  assert.equal(g.qs[2].hi, "विकास क्या है?"); assert.deepEqual([g.qs[3].en, g.qs[3].hi], ["Discuss NCF 2005.", "NCF 2005 की चर्चा कीजिए।"]);
  assert.equal(g.qs.length, 4); // an instruction, and a question asked once, are left out
});
