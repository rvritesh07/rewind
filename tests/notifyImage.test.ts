// A notification's picture (lib/pushServer NOTIFY_IMAGE): only pictures uploaded from Admin → Notifications are served
// or sent, never another stored file. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTIFY_IMAGE } from "../lib/pushServer";

test("only r2/notify/<uuid>.jpg counts as a notification picture", () => {
  assert.ok(NOTIFY_IMAGE.test("r2/notify/3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.jpg"));
  for (const p of ["r2/papers/x.pdf", "r2/notify/../papers/a.pdf", "r2/notify/3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.pdf", "notify/3f1c2a9e-1b2c-4d5e-8f90-a1b2c3d4e5f6.jpg", "r2/notify/x.jpg"])
    assert.ok(!NOTIFY_IMAGE.test(p), p);
});
