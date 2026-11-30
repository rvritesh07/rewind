// Revi's question list: a question split across two pages is joined, options read twice are kept once. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { clustered, cutOptions, merge, startsLate } from "../workers/data/src/merge";

test("options cut at a page break are joined to their question", () => {
  const p1 = [{ n: "ii", text: "Which protocol is faster?", options: ["a) TCP", "b) UDP", "c) SCTP", "d) All"] }, { n: "iii", text: "SCTP stands for :", options: ["a) Secure connection Transmission Protocol", "b) Stream Control Transmission Protocol"] }];
  const p2 = [{ n: "cont", text: "", options: ["c) Simple Control Transmission Protocol", "d) None"] }, { n: "iv", text: "The server program tells its TCP…", options: ["a) Active open", "b) Active close", "c) Passive close", "d) Passive open"] }];
  const m = merge([p1, p2]);
  assert.deepEqual(m.map((q) => q.n), ["ii", "iii", "iv"]);
  assert.equal((m[1].options as string[]).length, 4);
  assert.equal((m[1].options as string[])[3], "d) None");
});
test("the same question read twice keeps every option once", () => {
  const m = merge([[{ n: "5", text: "Pick one", options: ["(a) x", "(b) y"] }], [{ n: "5", text: "Pick one of these", options: ["(b) y", "(c) z", "(d) w"] }]]);
  assert.equal(m[0].text, "Pick one of these"); assert.deepEqual(m[0].options, ["(a) x", "(b) y", "(c) z", "(d) w"]);
});
test("a saved list with options stopping at b) is read again; true/false is not", () => {
  assert.ok(cutOptions([{ options: ["a) one", "b) two"] }]));
  assert.ok(!cutOptions([{ options: ["True", "False"] }]));
  assert.ok(!cutOptions([{ options: ["a) 1", "b) 2", "c) 3", "d) 4"] }]));
});
test("Section A's question 1 and Section B's question 1 both stay", () => {
  const m = merge([[{ n: "1", section: "Section A", text: "Choose the correct option: HTTP uses port", options: ["a) 80", "b) 21", "c) 25", "d) 110"] }],
    [{ n: "1", section: "Section B", text: "Explain the three-way handshake of TCP with a diagram." }]]);
  assert.equal(m.length, 2);
});
test("a page that doesn't repeat its section heading keeps the one before", () => {
  const m = merge([[{ n: "1", section: "Section A", text: "First question here" }], [{ n: "2", text: "Second question here" }]]);
  assert.equal(m[1].section, "Section A");
});
test("a list starting at iv or 4 is read again; one starting at 1 or i is not", () => {
  assert.ok(startsLate([{ n: "iv" }])); assert.ok(startsLate([{ n: "4" }])); assert.ok(!startsLate([{ n: "1" }])); assert.ok(!startsLate([{ n: "Q.i" }]));
});
test("a sub-question continued on the next page takes its main number", () => {
  const m = merge([[{ n: "1(a)", section: "Section-A", text: "Which layer of OSI is responsible for socket programming?" }],
    [{ n: "cont", text: "", options: ["(i) Network", "(ii) Transport", "(iii) Session", "(iv) Data link"] }, { n: "b", text: "(b) Which protocol is used for file transfer?", options: ["(i) FTP", "(ii) SMTP", "(iii) ARP", "(iv) RARP"] }]]);
  assert.deepEqual(m.map((q) => q.n), ["1(a)", "1(b)"]); assert.equal((m[0].options as string[]).length, 4); assert.equal(m[1].text, "Which protocol is used for file transfer?");
});
test("MCQ sub-questions run together into one are read again", () => {
  assert.ok(clustered([{ options: ["(i) FTP", "(ii) SMTP", "(iii) ARP", "(iv) RARP", "(i) Stream", "(ii) Datagram"] }]));
  assert.ok(!clustered([{ options: ["(i) FTP", "(ii) SMTP", "(iii) ARP", "(iv) RARP"] }]));
});
test("a 'cont' that is really the next sub-question becomes that sub-question, in its main question's section", () => {
  const m = merge([[{ n: "1(c)", section: "Section-A", text: "Which socket provides a reliable channel?", options: ["(i) Stream", "(ii) Datagram", "(iii) Both", "(iv) None of these"] }],
    [{ n: "cont", section: "Section-B", text: "(d) Port address is also known as", options: ["(i) Service point address", "(ii) Socket address"] }, { n: "e", section: "Section-B", text: "(e) UDP is ___ oriented protocol." }]]);
  assert.deepEqual(m.map((q) => q.n), ["1(c)", "1(d)", "1(e)"]); assert.equal((m[0].options as string[]).length, 4);
  assert.equal(m[1].section, "Section-A"); assert.equal(m[2].text, "UDP is ___ oriented protocol.");
});
