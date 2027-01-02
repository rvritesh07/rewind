// Which questions really came back in another year (lib/repeats). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { comeBack, readable, split, units, vocab, type Unit } from "../lib/repeats";
import { isInstruction } from "../lib/questions";
import { onlyQuestions, verdicts } from "../scripts/repeatJudge";
import type { PaperContent } from "../lib/rebuild/types";

// a small library, so that ordinary words are known and topic words stay rare
const filler = Array.from({ length: 2000 }, (_, i) => `Explain the main features of topic${i} with a suitable example and describe which one is the use of it in the process. इसकी मुख्य विशेषताओं का वर्णन कीजिए और यह क्या है`);
const known = (...t: string[]) => vocab([...filler, ...t.flatMap((x) => [x, x, x, x])]);
const u = (paper: number, text: string, k = 0): Unit => ({ paper, anchor: `0-${k}`, n: String(k + 1), text, mcq: false });
const years = [2024, 2023, 2022];
const run = (a: string, b: string) => comeBack([u(0, a), u(1, b)], years, known(a, b)).length;

test("the same question in other words, or badly scanned, is found; the clean copy is the one shown", () => {
  assert.equal(run("Explain osmosis with a suitable example.", "Explain osmosis with example."), 1);
  assert.equal(run("अमीबा में किस प्रकार का पोषण होता है ?", "अमीबा में किस प्रकार का पोषण होता है"), 1);
  assert.equal(run("हिन्दी भाषा के सम्बन्ध में मुंशी प्रेमचन्द ने क्या कहा?", "हिंदी भाषा के संबंध में मुंशी प्रेमचंद ने क्या कहा?"), 1);
  const good = "Explain the photosynthesis process in plants.", r = comeBack([u(0, "Explain the photosynthesls process in plants."), u(1, good)], years, known(good));
  assert.equal(r.length, 1); assert.equal(r[0].t, good);
  assert.equal(comeBack([u(0, "Which lens is used to correct ncarsightedness?"), u(1, "Which type of lens is used to correct nearsightedness?")], years, known("Which type of lens is used to correct nearsightedness?"))[0]?.t, "Which type of lens is used to correct nearsightedness?");
});

test("a different question is not a repeat", () => {
  assert.equal(run("यूनाइटेड किंगडम की राजधानी क्या है?", "बिहार का सबसे बड़ा जिला कौन है?"), 0); // Hindi is compared by its words
  assert.equal(run("Explain the advantages of database systems.", "Explain the disadvantages of database systems."), 0);
  assert.equal(run("Name any three human factors influencing the location of industry.", "Name any three physical factors influencing the location of industry."), 0);
  assert.equal(run("Which of these is an insulator?", "Which of these is not an insulator?"), 0);
  assert.equal(run("Find the roots of the quadratic polynomial x² − 15.", "Find the roots of the quadratic polynomial x² − 3."), 0);
  assert.equal(run("Which of the following is not correctly matched?", "Which one of the following is not correctly matched?"), 0);
});

test("the answer sheet's boxes, scan noise and instructions are never shown", () => {
  const v = known("पंजीयन सं. खण्डर प्रश्न संख्या दहाई प्राप्तांक इकाई", "रील कोड Roll Code योग कुल");
  for (const t of ["पंजीयन सं. खण्डर - B (Reg. No.) (खुण्ड-A w प्रश्न संख्या दहाई प्राप्तांक 2) प्रश्न दहाई इकाई", "रील कोड 8 38 23 (Roll Code.) 9 - o) b) 24 x x x - 10 25 X x 11 26 c)",
    "गोलीय दर्पण के केन्द्र को क्या कहते हैं ? د o O د o) O ध्रुव o", "All questions carry equal marks.", "saplings along the boundary of the park are what shape?", "Prove that 5 is an irrational number."]) assert.equal(readable(t, v), "", t);
});

test("two years are needed, and one file under two years is not a repeat", () => {
  const q = "Explain osmosis with a suitable example.";
  assert.equal(comeBack([u(0, q), u(1, q)], [2024, 2024], known(q)).length, 0);
  const same = Array.from({ length: 10 }, (_, k) => `Explain the zebra${k}ology theory in detail.`), v = known(...same);
  assert.equal(comeBack(same.flatMap((t, k) => [u(0, t, k), u(1, t, k)]), years, v).length, 0);
});

test("parts of 'answer the following' are questions of their own; a bilingual paper is read in each language", () => {
  const c: PaperContent = { v: 1, instructions: [], sections: [{ questions: [{ n: "1", text: "Answer the following questions:", parts: [{ n: "a", text: "What is a cell?" }, { n: "b", text: "What is a gene?" }] }, { n: "2", text: "Define force. 2", alt: { text: "Define energy." } }] }] };
  assert.deepEqual(units(c, 0).map((x) => [x.n, x.text]), [["1 (a)", "What is a cell?"], ["1 (b)", "What is a gene?"], ["2", "Define force."], ["2", "Define energy."]]);
  assert.deepEqual(split("DNA की संरचना क्या है ? What is the structure of DNA ?"), ["DNA की संरचना क्या है ?", "What is the structure of DNA ?"]);
});

test("a heading printed every year is not a question, however it was scanned", () => {
  for (const t of ["Section . B there are 5 Long Answer Type Questions. Answer any 4 questtons in approximately 200 to 250 words each, for which 10 marks are prescribed.",
    "Use of any electronic appliance is strictly prohibited. Short Answer Type Questiona compulsory to answer each question :", "Section . B there are 5 long answer type questions. Answer any 4 questio! , for which 10 marks are prescribed.",
    "Section - B, there are 5 long answer tyne questions out of which any 3 Question are to be answered.", "Candidates are requiet to give thetr ansWers in their own words as far as practicable.", "Draw neat and clear diagrams wherever necessary.",
    "खण्ड-ख में कुल 2 दीर्घ उत्तरीय प्रश्न हैं, जिनमें से किसी एक प्रश्न का उत्तर लगभग 200 से 250 शब्दों में देना है, जिसके लिए 10 अंक निर्धारित है ।", "इस परीक्षण पुस्तिका में 120 प्रश्नांश दिए गए हैं ।"]) assert.ok(isInstruction(t), t);
  for (const t of ["What will you do for the betterment of Chetna Session in school ?", "Which Mughal Emperor prohibited the use of tobacco?", "Dr. Ranganathan prescribed which five fundamental categories?", "Find the length of the wire from the point O to the top of Section B.",
    "6 cm त्रिज्या वाले एक वृत्त के एक त्रिज्यखण्ड का क्षेत्रफल ज्ञात कीजिए", "फ़ादर बुल्के के व्यक्तित्व को अपने शब्दों में लिखिए।"]) assert.ok(!isInstruction(t), t);
  const c: PaperContent = { v: 1, instructions: [], sections: [{ questions: [{ n: "1", text: "Describe the classification of immunoglobulins and their properties.Section–B (Short Answer Type Questions) 4×8=32" }] }] };
  assert.equal(units(c, 0)[0].text, "Describe the classification of immunoglobulins and their properties.");
});

test("only lines read as questions are shown; one not read yet waits, and a reply that isn't a list of numbers decides nothing", () => {
  assert.deepEqual(verdicts("2, 3h", 4), [1, 0, 2, 1]); assert.deepEqual(verdicts("none", 2), [1, 1]);
  for (const bad of ["Here are the bad lines: 2", "9", ""]) assert.equal(verdicts(bad, 4), null, bad);
  assert.deepEqual(onlyQuestions([{ t: "What is a cell?" }], {}), { again: [], waiting: 1 });
});
