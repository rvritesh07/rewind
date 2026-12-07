import { NextResponse } from "next/server";
import { d1One, isSyncKey } from "@/lib/d1";
import { emailCode, sign, useCode, verify } from "@/lib/auth";
import { r2Signed } from "@/lib/r2";
import { mailProbe } from "@/lib/mail";

export const dynamic = "force-dynamic";
// The deep check the uptime job runs (.github/workflows/uptime.yml), behind the sync key: the database answers, an email
// code can be made and used, a session can be signed and checked, a paper's PDF opens from R2, and email can go out.
// It signs in as a made-up "monitor" id (no account row), so nothing a student sees changes. Answers 200 only if all pass.
export async function GET(req: Request) {
  if (!(await isSyncKey(req.headers.get("x-sync-key")))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  const out: Record<string, string> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    const t = Date.now();
    try { await fn(); out[name] = `ok ${Date.now() - t}ms`; } catch (e) { out[name] = `FAIL ${(e as Error).message}`.slice(0, 200); }
  };
  let file = "";
  await step("database", async () => { const r = await d1One<{ file_path: string }>("SELECT file_path FROM papers WHERE published AND file_path LIKE 'r2/%' LIMIT 1"); if (!r) throw new Error("no papers"); file = r.file_path; });
  await step("sign-in code", async () => { const c = await emailCode("monitor", "magic"); if ((await useCode("monitor", "magic", c)) !== "ok") throw new Error("code not accepted"); });
  await step("session", async () => {
    const { token } = await sign({ id: "monitor", email: "monitor@rewindpyq.com", email_confirmed_at: new Date().toISOString(), full_name: null, avatar_url: null, password_hash: null });
    if (!(await verify(token))) throw new Error("token not accepted");
  });
  await step("paper pdf", async () => {
    if (!file) throw new Error("no paper to open");
    const r = await fetch(await r2Signed(file, { expires: 60 }), { headers: { range: "bytes=0-4" }, signal: AbortSignal.timeout(15_000) });
    const head = await r.text();
    if (!r.ok || !head.startsWith("%PDF")) throw new Error(`answered ${r.status}`);
  });
  await step("email", async () => { const m = await mailProbe(new URL(req.url).searchParams.has("send")); if (m === "none") throw new Error("no way to send"); out.mailer = m; });
  const ok = Object.entries(out).every(([k, v]) => k === "mailer" || v.startsWith("ok")); // "mailer" says which way email goes, not a step
  return NextResponse.json({ ok, ...out }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
