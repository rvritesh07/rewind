import { strict as a } from "node:assert";
import test from "node:test";
import robots from "../app/robots";

const open = () => {
  const r = robots().rules;
  return (Array.isArray(r) ? r : [r]).find((x) => x.userAgent === "*")!;
};

test("paper files stay shut: a crawler can't pass the person check, so each one only led it to the blocked /verify", () => {
  a.ok(![open().allow].flat().includes("/api/file"));
});

test("paper pictures stay shut: an undrawn one wakes the paid container to draw it", () => {
  a.ok(![open().allow].flat().includes("/api/thumb"));
  a.ok([open().disallow].flat().includes("/api/"));
});

test("the admin and a student's own pages stay out", () => {
  const no = [open().disallow].flat();
  for (const p of ["/admin", "/verify", "/account", "/removal?"]) a.ok(no.includes(p), p);
});
