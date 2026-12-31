import test from "node:test"; import assert from "node:assert/strict";
import { findBody, movePage, type Body } from "../lib/uploadPick";
const b = (name: string, short_name: string | null = null): Body => ({ id: name, name, short_name, category_id: "x" });
const list = [b("Central University of Jharkhand", "CUJ"), b("Jharkhand Academic Council", "JAC"), b("Central Board of Secondary Education", "CBSE"), b("Ranchi University", "RU"), b("University of Ranchi Women's College"), b("Jacob Institute")];
test("a typed name finds the board it means, its short name first", () => {
  assert.deepEqual(findBody(list, "jac", 9).map((x) => x.name), ["Jharkhand Academic Council", "Jacob Institute"]);
  assert.equal(findBody(list, "ranchi uni", 9)[0].name, "Ranchi University");
  assert.equal(findBody(list, "jharkhand council", 9)[0].short_name, "JAC"); // words in any order
  assert.deepEqual(findBody(list, "  ", 9), []); assert.deepEqual(findBody(list, "zzz", 9), []);
});
test("a page moves to the place tapped and the others keep their order", () => {
  assert.deepEqual(movePage([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]); assert.deepEqual(movePage([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]);
});
