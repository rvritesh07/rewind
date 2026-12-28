// The writing board and the published page must agree: text → board → text keeps every word, mark and block.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pieces, toDoc, toText, youtubeId, type Node } from "../lib/blogText";

test("an article opened in the board and saved again is the same article", () => {
  const src = "## The plan\n\nSee [NTA](https://nta.ac.in/x) and **bold [in](/papers)**.\nSecond line, *soft* and `code`.\n\n### Small\n\n- one\n- two\n   - inner\n   - more\n\n3. three\n4. four\n\n> said\n> twice\n\n```\nAsk me\n  five questions\n```\n\n---\n\n| A | B |\n|---|---|\n| 1 | **2** |\n| x \\| y |  |\n\n![A desk](r2/notify/3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.jpg \"My desk\")\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const doc = toDoc(src), again = toDoc(toText(doc)); assert.equal(toText(again), toText(doc)); const said = (n: Node): string => (n.text || "") + (n.content || []).map(said).join(""); assert.equal(said(again), said(doc));
  assert.deepEqual(doc.content!.map((n) => n.type), ["heading", "paragraph", "heading", "bulletList", "orderedList", "blockquote", "codeBlock", "horizontalRule", "table", "picture", "video"]); assert.deepEqual(again.content!.map((n) => n.type), doc.content!.map((n) => n.type)); assert.deepEqual(again.content!.slice(3), doc.content!.slice(3));
  assert.deepEqual(toDoc("![x](https://evil.example/a.jpg)").content![0].type, "paragraph"); // only our own pictures
});

test("words that look like marks stay words", () => {
  const t = (text: string, ...marks: string[]): Node => ({ type: "text", text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
  const p = (...content: Node[]): Node => ({ type: "paragraph", content });
  for (const n of [p(t("# not a heading")), p(t("- not a list")), p(t("12. not a list")), p(t("5 * 3 * 2 = 30 and a\\b `x`")), p(t("> no")), p(t("---")), p(t("$$ no")), p(t("[a](https://b.in)")), p(t("| a | b |")), p(t("All of it bold", "bold")), p(t("a "), t("b", "bold"), t("c", "bold", "italic"), t("d", "italic"), t("e")), p(t("x* y", "bold"))])
    assert.deepEqual(toDoc(toText({ type: "doc", content: [n] })).content, [n], JSON.stringify(n));
  // random runs of text and marks, 3,000 times
  let seed = 7; const r = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n; const bits = ["a", "*", "**", "`", "[", "](", ")", "\\", "#", "1.", "-", "|", "क्या", "$$", "!", ">", "_"];
  const same = (a: string[] | undefined, b: string[]) => (a || []).join() === b.join();
  for (let k = 0; k < 3000; k++) {
    const runs: Node[] = [];
    for (let j = 0; j < 1 + r(4); j++) { const m = [[], ["bold"], ["italic"], ["bold", "italic"]][r(4)]; if (runs.length && same(runs.at(-1)!.marks?.map((x) => x.type), m)) continue; runs.push(t(`w${bits[r(bits.length)]}${bits[r(bits.length)]}w`, ...m)); }
    const n = p(...runs); assert.deepEqual(toDoc(toText({ type: "doc", content: [n] })).content, [n], JSON.stringify(n));
  }
});

test("YouTube addresses, however they are copied", () => {
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s", "youtu.be/dQw4w9WgXcQ?si=x", "https://m.youtube.com/watch?app=m&v=dQw4w9WgXcQ", "https://youtube.com/shorts/dQw4w9WgXcQ"]) assert.equal(youtubeId(u), "dQw4w9WgXcQ", u);
  for (const u of ["https://evil.example/watch?v=dQw4w9WgXcQ", "see youtu.be/dQw4w9WgXcQ", "https://youtube.com/@x"]) assert.equal(youtubeId(u), null, u);
  assert.deepEqual(pieces("[x](javascript:alert(1))"), ["[x](javascript:alert(1))"]);
});
