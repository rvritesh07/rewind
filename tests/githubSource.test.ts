// The "github" site reader (lib/crawler/adapters): a repository's file list → paper links named by their course folder. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { githubLinks } from "../lib/crawler/adapters";

test("github reader: PDFs under the root, named by course folder, skips excluded files", () => {
  const s = { link_pattern: "\\.pdf$", exclude_pattern: "tutorial|solution", include_pattern: null } as never;
  const links = githubLinks(s, { repo: "a/b", branch: "main", root: "all papers/" }, [
    "README.md", "all papers/Calculus/bhopal/MAT1011 CAT1 WIN 2020.pdf", "all papers/Calculus/Tutorial 2.pdf",
    "all papers/OS/CSE2005 FAT.pdf", "other/x.pdf"]);
  assert.deepEqual(links.map((l) => [l.link_text, l.heading]), [["Calculus", "Calculus > bhopal"], ["OS", "OS"]]);
  assert.equal(links[0].url, "https://raw.githubusercontent.com/a/b/main/all%20papers/Calculus/bhopal/MAT1011%20CAT1%20WIN%202020.pdf");
  assert.match(links[0].row_text, /^MAT1011 CAT1 WIN 2020\.pdf · /);
});
