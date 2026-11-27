// Reader markdown → lines for the rules reader. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mdLines } from "../lib/rebuild/markdown";
import { parsePaper } from "../lib/rebuild/parse";

const md = `{0}------------------------------------------------

# **Data Mining** (BCA-603)

Time : 3 Hours Full Marks : 70

1. What is data mining? Explain the KDD process. [10]

| 2. | Define a data warehouse. | 5 |
|---|---|---|

{1}------------------------------------------------

3. Write short notes on *clustering* and ![x](img.png) classification. [5]
`;
test("pages, headings, tables and inline marks", () => {
  const { lines, pages } = mdLines(md);
  assert.equal(pages, 2);
  assert.deepEqual(lines.map((l) => [l.page, l.text]), [[1, "Data Mining (BCA-603)"], [1, "Time : 3 Hours Full Marks : 70"],
    [1, "1. What is data mining? Explain the KDD process. [10]"], [1, "2. Define a data warehouse. 5"], [2, "3. Write short notes on clustering and classification. [5]"]]);
});
test("the rules reader finds the questions", () => {
  const { lines, pages } = mdLines(md); const c = parsePaper(lines, pages);
  assert.equal(c.sections.flatMap((s) => s.questions).length, 3); assert.equal(c.maxMarks, 70);
});
test("reader math and decoration", () => {
  const { lines } = mdLines("\\* \\* \\* \\*\n\n$$1 0 \\times 1 = 1 0$$\n\n● ● ●\n");
  assert.deepEqual(lines.map((l) => l.text), ["10×1=10"]);
});
