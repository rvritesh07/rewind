import { strict as a } from "node:assert";
import test from "node:test";
import robots from "../app/robots";

const open = () => {
  const r = robots().rules;
  return (Array.isArray(r) ? r : [r]).find((x) => x.userAgent === "*")!;
};

test("search engines may read a paper's PDF and its picture", () => {
  const allow = [open().allow].flat();
  a.ok(allow.includes("/api/file"), "the PDF itself");
  a.ok(allow.includes("/api/thumb"), "the first-page picture, or paper pages have no indexable image");
});

test("the rest of the API, the admin and a student's own pages stay out", () => {
  const no = [open().disallow].flat();
  for (const p of ["/admin", "/api/", "/verify", "/account"]) a.ok(no.includes(p), p);
});
