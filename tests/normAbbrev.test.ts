import { strict as a } from "node:assert";
import test from "node:test";
import { norm } from "../lib/crawler/classify";

// A university writes its courses one way in our catalogue and another way in its own paper links. These pairs are
// real: Mahatma Gandhi University, Kottayam lists "B.Sc" and "B.Com" while its links read "3696-BSc-..." and
// "5804-BCom-...". Before this, 982 of its papers sat in the Inbox as "class/course not recognised".
test("a course written with dots matches the same course without them", () => {
  for (const [a1, b1] of [["B.Sc", "BSc"], ["B.Com", "BCom"], ["B.A.", "BA"], ["M.Com", "MCom"],
    ["B.Tech", "BTech"], ["M.D.", "MD"], ["Ph.D", "PhD"], ["B.B.A", "BBA"]])
    a.equal(norm(a1), norm(b1), `${a1} should match ${b1}`);
});

test("it only collapses abbreviations, not ordinary words", () => {
  a.equal(norm("Anatomy and Applied Botany"), "anatomy and applied botany");
  a.equal(norm("example.com/papers"), "example com papers", "a domain is still split, as before");
  a.equal(norm("Quantitative Economics"), "quantitative economics");
});

test("the course names it has to tell apart stay apart", () => {
  a.notEqual(norm("B.Sc"), norm("M.Sc"));
  a.notEqual(norm("BA"), norm("BBA"));
  a.notEqual(norm("B.Com"), norm("BCA"));
});
