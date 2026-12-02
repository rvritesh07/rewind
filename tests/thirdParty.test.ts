// Another website's marks on a paper (lib/rebuild/thirdParty): coaching sites' names, addresses and "downloaded from"
// lines count; the board's or university's own address, emails and ordinary text don't. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { thirdPartyMarks } from "../lib/rebuild/thirdParty";

test("a clean university paper has no marks", () => {
  assert.deepEqual(thirdPartyMarks("Sido Kanhu Murmu University, Dumka. www.skmu.ac.in  B.C.A. Semester II Examination 2019. Q1. Explain e.g. the stack. Contact: exam@skmu.ac.in"), []);
  assert.deepEqual(thirdPartyMarks("CISCE www.cisce.org ICSE 2024 Physics. Find the value of x.y if x = 2"), []);
});
test("coaching sites, their addresses and 'downloaded from' lines are found", () => {
  assert.ok(thirdPartyMarks("Downloaded from www.collegedekho.com").length > 0);
  assert.ok(thirdPartyMarks("Physics 2019 · selfstudys.com").includes("selfstudys.com"));
  assert.ok(thirdPartyMarks("Join our Telegram channel for more papers").length > 0);
  assert.ok(thirdPartyMarks("For more papers visit www.examguru.in").includes("www.examguru.in"));
});
