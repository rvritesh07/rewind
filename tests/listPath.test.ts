import { strict as a } from "node:assert";
import test from "node:test";
import { listPaths } from "../lib/listPath";
import type { Facet } from "../lib/types";

const f = (body: string, program: string, subject: string): Facet => ({
  category_id: "school", body_id: body, body: body.toUpperCase(), body_short: body.toUpperCase(), body_hi: null,
  program_id: program, program: program.replace("p", "Class "), program_hi: null,
  subject_id: subject, subject: subject === "s1" ? "Mathematics" : "Physics", subject_hi: null,
  year: 2023, variant: "Main exam", n: 3,
} as unknown as Facet);

test("a course id shared by two boards does not throw, and both get an address", () => {
  // this threw "Cannot read properties of undefined" before, inside render, killing the search box
  const rows = [f("jac", "p10", "s1"), f("cbse", "p10", "s1"), f("cbse", "p10", "s2")];
  const P = listPaths(rows);
  a.equal(P.path({ body: "jac", program: "p10" }), "/pyq/jac/class-10");
  a.equal(P.path({ body: "cbse", program: "p10" }), "/pyq/cbse/class-10");
  a.equal(P.path({ body: "cbse", program: "p10", subject: "s2" }), "/pyq/cbse/class-10/physics");
});

test("an address still reads back to its ids", () => {
  const P = listPaths([f("jac", "p10", "s1"), f("cbse", "p10", "s1")]);
  a.deepEqual(P.ids(["cbse", "class-10", "mathematics"]), { body: "cbse", program: "p10", subject: "s1" });
  a.equal(P.ids(["nope"]), null);
});
