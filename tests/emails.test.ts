// Rewind's emails: every one renders, links and text are escaped. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLES, codeEmail, renderEmail, renderText, uploadDeclined } from "../lib/emailTemplates";

test("every email renders with its logo, title and a plain-text copy", () => {
  for (const [k, e] of Object.entries(SAMPLES)) {
    if (k.startsWith("weekly-")) continue; // posters, a different shape: tests/digest.test.ts
    const h = renderEmail(e, "https://x.test");
    assert.ok(h.includes("https://x.test/icons/icon-192.png") && (e.code ? h.includes(e.code.value) : h.includes(e.status)), k);
    assert.ok(h.includes("rewind<span") && h.includes("Unsubscribe"), k);
    assert.ok(renderText(e).includes(e.title[0]), k);
  }
});
test("what a student typed can't break the email", () => {
  const h = renderEmail(uploadDeclined({ name: "<b>x</b>", title: "a\"><script>", reason: "<img src=x>" }));
  assert.ok(!h.includes("<script>") && !h.includes("<img src=x>") && !h.includes("<b>x</b>"));
});
test("a code email shows the code as one run of digits, in the subject and the text copy too", () => {
  for (const kind of ["signup", "magic", "recovery"] as const) {
    const e = codeEmail({ kind, code: "070511" });
    assert.ok(e.subject.startsWith("070511 ") && renderEmail(e).replace(/<\/?span[^>]*>/g, "").includes(">070511</p>") && renderText(e).includes("Your verification code is 070511"), kind);
  }
});
