// Visits: where people came from, what counts as a page, and that nothing personal is kept. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { countersOf, pageOf, sourceOf } from "../lib/visits";

const PHONE = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36";
test("where a visit came from", () => {
  for (const [ref, want] of [["https://www.google.com/", "Google"], ["https://www.google.co.in/search?q=x", "Google"], ["android-app://com.google.android.googlequicksearchbox/", "Google"], ["https://chatgpt.com/", "ChatGPT"],
    ["https://l.instagram.com/?u=x", "Instagram"], ["https://web.whatsapp.com/", "WhatsApp"], ["", "Direct"], ["https://rewindpyq.com/papers", "Direct"], ["https://notgoogle.com/", "Other websites"], ["https://google.com.evil.example/", "Other websites"]] as const) assert.equal(sourceOf(ref), want, ref);
  assert.equal(sourceOf("", "", "chatgpt.com"), "ChatGPT");
  assert.equal(sourceOf("https://www.google.com/", "qr"), "QR poster");
  assert.equal(sourceOf("", "constructor"), "Direct");
});
test("a page is its address only: nothing typed, no admin, no made-up ones", () => {
  assert.equal(pageOf("/pyq/jac/class-10/"), "/pyq/jac/class-10");
  assert.equal(pageOf("/"), "/");
  for (const p of ["/papers?q=my name", "/admin", "/admin/relay", "/api/x", "papers", "/<script>", "/" + "a".repeat(200), 5]) assert.equal(pageOf(p), null, String(p));
});
test("one visit adds to a few totals; the next page only to its own; robots to none", () => {
  assert.deepEqual(countersOf({ p: "/", visit: true, first: true, fresh: true, ref: "https://www.google.com/" }, PHONE, 9), [["page", "/"], ["src", "Google"], ["hour", "09"], ["who", "new"], ["dev", "Phone"]]);
  assert.deepEqual(countersOf({ p: "/faq" }, PHONE, 9), [["page", "/faq"]]);
  assert.deepEqual(countersOf({ e: "limit" }, PHONE, 9), [["ev", "limit"]]);
  assert.deepEqual(countersOf({ e: "anything" }, PHONE, 9), []);
  assert.deepEqual(countersOf({ p: "/" }, "Googlebot/2.1", 9), []);
});
