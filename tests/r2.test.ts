import { strict as a } from "node:assert";
import test from "node:test";

const clear = () => { for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_SECRET_ACCESS_KE", "DATA_SYNC_KEY"]) delete process.env[k]; };

test("R2 is off unless all three settings are there", async () => {
  clear();
  const { r2On } = await import("../lib/r2");
  a.equal(r2On(), false);
  process.env.R2_ACCOUNT_ID = "acct"; process.env.R2_ACCESS_KEY_ID = "key";
  a.equal(r2On(), false, "two of three is still off");
  process.env.R2_SECRET_ACCESS_KEY = "sec";
  a.equal(r2On(), true);
  clear();
});

test("with no keys and no way to reach the site, storage says so in plain words", async () => {
  clear();
  const { r2Put } = await import("../lib/r2");
  // it used to die inside the signer with "accessKeyId is a required option", which read like a credentials
  // problem rather than a job that was never given any — 56,087 crawled papers were lost behind that message
  await a.rejects(() => r2Put("r2/x.pdf", new Uint8Array([1])), /R2 is not set up/);
});
