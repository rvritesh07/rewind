import { NextResponse } from "next/server";
import { d1All, d1Run } from "@/lib/d1";
import { tooMany } from "@/lib/auth";
import { personOf, roleOf, isFullRole } from "@/lib/roles";

export const dynamic = "force-dynamic";
// Crash reports from students' browsers (components/ErrorReport). One row per kind of error (same message and first
// stack line), counted; a kind never seen before sends a push to the owner's phone (ntfy, like the site check).
// GET: the latest kinds, for the owner and admins.
const TABLE = "CREATE TABLE IF NOT EXISTS client_errors (hash TEXT PRIMARY KEY, message TEXT NOT NULL, stack TEXT, path TEXT, ua TEXT, n INTEGER NOT NULL DEFAULT 1, first_at TEXT NOT NULL, last_at TEXT NOT NULL)";
let made = false;
const table = async () => { if (!made) { await d1Run(TABLE); made = true; } };
const topic = () => (process.env.NTFY_TOPIC || "").trim(); // a secret: anyone who knows it can read the pushes
const ipOf = (req: Request) => req.headers.get("x-real-ip") || req.headers.get("cf-connecting-ip") || "unknown";

export async function POST(req: Request) {
  const raw = await req.text(); if (raw.length > 4000) return new NextResponse(null, { status: 413 });
  let b: { m?: unknown; s?: unknown; p?: unknown };
  try { b = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  const message = String(b.m || "").slice(0, 300).trim(), stack = String(b.s || "").slice(0, 1500), path = String(b.p || "").slice(0, 200);
  if (!message || !path.startsWith("/")) return new NextResponse(null, { status: 400 });
  if (await tooMany([`er:ip:${ipOf(req)}`], 30)) return new NextResponse(null, { status: 429 });
  const first = stack.split("\n").find((l) => /\d+:\d+/.test(l))?.replace(/\?[^:)]*/, "").trim() || "";
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${message}|${first}`))).toString("hex").slice(0, 32);
  const now = new Date().toISOString(), ua = (req.headers.get("user-agent") || "").slice(0, 200);
  await table();
  const r = await d1All<{ n: number }>("INSERT INTO client_errors (hash, message, stack, path, ua, first_at, last_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (hash) DO UPDATE SET n = n + 1, last_at = excluded.last_at, path = excluded.path, ua = excluded.ua RETURNING n", [hash, message, stack, path, ua, now, now]);
  if (r[0]?.n === 1 && !(await tooMany(["er:push"], 10))) // a new kind of crash: tell Ritesh (at most 10 an hour)
    if (/^[\w-]{8,64}$/.test(topic())) await fetch(`https://ntfy.sh/${topic()}`, { method: "POST", headers: { Title: "New error on Rewind", Tags: "warning" }, body: `${message}\non ${path}`, signal: AbortSignal.timeout(5000) }).catch(() => {});
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  if (!isFullRole(await roleOf(await personOf(req)))) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  await table();
  const list = await d1All("SELECT message, stack, path, ua, n, first_at, last_at FROM client_errors ORDER BY last_at DESC LIMIT 50");
  return NextResponse.json({ list }, { headers: { "cache-control": "no-store" } });
}
