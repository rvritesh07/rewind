import webpush from "web-push";
import { mailUser } from "@/lib/mail";
import { paperLive, requestFound, requestNotFound, uploadDeclined } from "@/lib/emailTemplates";
import { logStaff } from "@/lib/roles";
import { SITE } from "@/lib/site";
import { d1All, d1Batch, d1One, d1Run, marks, uuid } from "@/lib/d1";
import { pushLine } from "@/lib/voice";

// web-push builds the encrypted message; fetch delivers it (web-push's own sender needs Node's https, which Cloudflare
// Workers don't have). A failed delivery throws with statusCode, as web-push's would.
type PushOpts = { TTL: number; urgency: "very-low" | "low" | "normal" | "high" };
async function send(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, data: string, o: PushOpts) {
  const d = webpush.generateRequestDetails(sub, data, o);
  const r = await fetch(d.endpoint, { method: d.method, headers: d.headers as Record<string, string>, body: d.body as unknown as BodyInit });
  if (!r.ok) throw Object.assign(new Error(`push ${r.status}`), { statusCode: r.status });
}

// Phone notifications, kept on Cloudflare D1: subscriptions, upload notices, announcements and their send log.
// Web Push keys: made here the first time they're needed and kept only in D1 (never in code or the browser).
type Keys = { public_key: string; private_key: string; hook_key: string; site_url: string };
let cached: Keys | null = null;
export async function pushKeys(origin?: string): Promise<Keys> {
  if (cached) return cached;
  let k = await d1One<Keys>("SELECT public_key, private_key, hook_key, site_url FROM push_keys WHERE id = 1");
  if (!k) {
    const v = webpush.generateVAPIDKeys(); const hook = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
    await d1Run("INSERT OR IGNORE INTO push_keys (id, public_key, private_key, hook_key, site_url) VALUES (1, ?, ?, ?, ?)", [v.publicKey, v.privateKey, hook, (/^https:/.test(SITE.url) ? SITE.url : origin || SITE.url).replace(/\/$/, "")]);
    k = await d1One<Keys>("SELECT public_key, private_key, hook_key, site_url FROM push_keys WHERE id = 1");
  }
  if (!k) throw new Error("push keys unavailable");
  return (cached = k);
}
const now = () => new Date().toISOString();
/** Monday 00:00 in India, as UTC (the leaderboard's week). */
export function weekStart() {
  const ist = new Date(Date.now() + 5.5 * 3600_000); const d = (ist.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - d) - 5.5 * 3600_000).toISOString();
}

/** A phone notification for a student (if they allowed them), and an in-app pop-up unless popup is false. */
export async function addNotice(n: { user_id: string; kind: string; paper_id?: string | null; title?: string | null; detail?: string | null }, popup = true) {
  const id = uuid();
  await d1Run("INSERT INTO upload_notices (id, user_id, kind, paper_id, title, detail, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, n.user_id, n.kind, n.paper_id || null, n.title || null, n.detail || null, popup ? null : new Date().toISOString()]);
  await sendNotice(id).catch((e) => console.error("push notice", (e as Error).message));
  // and an email, for the two that matter most: the paper went live, or it couldn't be published
  if (n.kind === "published") await mailUser(n.user_id, (name) => paperLive({ name, title: n.title || "Your paper", detail: n.detail, paperId: n.paper_id }));
  else if (n.kind === "rejected") await mailUser(n.user_id, (name) => uploadDeclined({ name, title: n.title || "Your upload", reason: n.detail }));
  // a paper they asked for: found (with the paper) or not found (with the team's reason)
  else if (n.kind === "request-found" && n.paper_id) await mailUser(n.user_id, (name) => requestFound({ name, title: n.title || "Your paper", paperId: n.paper_id! }));
  else if (n.kind === "request-dismissed") await mailUser(n.user_id, (name) => requestNotFound({ name, title: n.title || "Your request", reason: n.detail }));
  return id;
}

type Payload = { user_id: string; kind: string; title: string | null; detail: string | null; paper_id: string | null; rank_week: number | null };
// Short and plain: one line saying what happened, one line saying which paper.
export function message(p: Payload) {
  const what = [p.title, p.detail].filter(Boolean).join(" · ") || "Your paper";
  if (p.kind === "published") return { title: "Your paper is published", body: p.rank_week ? `${what}\nYou're #${p.rank_week} this week` : what, url: p.paper_id ? `/paper/${p.paper_id}` : "/leaderboard", lb: true };
  if (p.kind === "duplicate") return { title: "Already on Rewind", body: `${what} was already here. Thanks!`, url: p.paper_id ? `/paper/${p.paper_id}` : "/upload", lb: false };
  if (p.kind === "request-found") return { title: "We found your paper", body: what, url: p.paper_id ? `/paper/${p.paper_id}` : "/account", lb: false };
  if (p.kind === "request-dismissed") return { title: "Couldn't find your paper", body: [p.title, p.detail].filter(Boolean).join("\n") || "Your request", url: "/account", lb: false };
  if (p.kind === "improved") return { title: "Thanks for the clearer copy", body: `${what} now uses your upload.`, url: p.paper_id ? `/paper/${p.paper_id}` : "/", lb: false };
  return { title: "Couldn't publish your paper", body: `${p.title || "Your upload"} — try a clear, full-page copy.`, url: "/upload", lb: false };
}

export async function sendNotice(id: string) {
  const n = await d1One<Payload>("SELECT user_id, kind, title, detail, paper_id FROM upload_notices WHERE id = ?", [id]); if (!n) return { sent: 0 };
  const subs = await d1All<{ endpoint: string; p256dh: string; auth: string }>("SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?", [n.user_id]);
  if (!subs.length) return { sent: 0 };
  const k = await pushKeys();
  // this week's place on the leaderboard (uploads only, from the D1 copy of papers)
  const rk = n.kind === "published" ? await d1One<{ r: number }>(`WITH per AS (SELECT uploaded_by uid, COUNT(*) c, COALESCE(SUM(downloads), 0) d FROM papers WHERE published AND origin = 'upload' AND uploaded_by IS NOT NULL AND datetime(created_at) >= datetime(?) GROUP BY 1),
    rk AS (SELECT uid, RANK() OVER (ORDER BY c DESC, d DESC) r FROM per) SELECT r FROM rk WHERE uid = ?`, [weekStart(), n.user_id]).catch(() => null) : null;
  const pl: Payload = { ...n, rank_week: rk?.r ?? null }; const m = message(pl);
  webpush.setVapidDetails(`${k.site_url}/about`, k.public_key, k.private_key);
  const data = JSON.stringify({ ...m, tag: `notice-${id}`, paper: pl.paper_id });
  let sent = 0;
  await Promise.all((subs || []).map(async (s) => {
    try {
      await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 7 * 86400, urgency: "normal" });
      sent++; await d1Run("UPDATE push_subs SET last_ok = ? WHERE endpoint = ?", [now(), s.endpoint]);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await d1Run("DELETE FROM push_subs WHERE endpoint = ?", [s.endpoint]); // notifications turned off on that phone
    }
  }));
  return { sent };
}

/** "Notifications are on", to the phone that just switched them on (its worker also tells the open app it arrived). */
export async function sendHello(s: { endpoint: string; p256dh: string; auth: string }) {
  const k = await pushKeys(); webpush.setVapidDetails(`${k.site_url}/about`, k.public_key, k.private_key);
  const data = JSON.stringify({ title: "Notifications are on", body: "We'll tell you when your paper goes live.", tag: "hello", url: "/", hello: true });
  await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 120, urgency: "high" });
  return true;
}

type Sub = { endpoint: string; p256dh: string; auth: string; user_id: string };
/** Sends one message to many phones, 25 at a time. Phones that turned notifications off are forgotten. */
async function blast(subs: Sub[], data: string) {
  const k = await pushKeys();
  webpush.setVapidDetails(`${k.site_url}/about`, k.public_key, k.private_key);
  let ok = 0; const gone: string[] = []; const okUsers = new Set<string>();
  for (let i = 0; i < subs.length; i += 25) {
    await Promise.all(subs.slice(i, i + 25).map(async (s) => {
      try { await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 2 * 86400, urgency: "normal" }); ok++; okUsers.add(s.user_id); }
      catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) gone.push(s.endpoint); }
    }));
  }
  for (let i = 0; i < gone.length; i += 90) await d1Run(`DELETE FROM push_subs WHERE endpoint IN (${marks(gone.slice(i, i + 90))})`, gone.slice(i, i + 90));
  return { ok, okUsers };
}

export type Audience = { type: "all" | "body" | "program" | "me"; id?: string };
/** Who an announcement reaches: phones with notifications on, narrowed to a university / course by the papers the
 *  student saved or uploaded (or a paper they requested from that university). */
export async function audienceUsers(aud: Audience, me?: string): Promise<string[]> {
  const subs = "SELECT DISTINCT user_id FROM push_subs";
  const linked = `SELECT x.uid, g.id program_id, g.body_id FROM (SELECT user_id uid, paper_id pid FROM saved_papers UNION SELECT uploaded_by, id FROM papers WHERE uploaded_by IS NOT NULL) x
    JOIN papers p ON p.id = x.pid JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id`;
  let rows: { user_id: string }[] = [];
  if (aud.type === "all") rows = await d1All(subs);
  else if (aud.type === "me") rows = me ? await d1All(`${subs} WHERE user_id = ?`, [me]) : [];
  else if (aud.type === "program" && aud.id) rows = await d1All(`${subs} WHERE user_id IN (SELECT uid FROM (${linked}) WHERE program_id = ?)`, [aud.id]);
  else if (aud.type === "body" && aud.id) rows = await d1All(`${subs} WHERE user_id IN (SELECT uid FROM (${linked}) WHERE body_id = ?)
    OR user_id IN (SELECT r.user_id FROM paper_requests r JOIN bodies b ON b.id = ? WHERE lower(r.body) = lower(b.name) OR lower(r.body) = lower(COALESCE(b.short_name, '#')))`, [aud.id, aud.id]);
  return rows.map((r) => r.user_id);
}

/** A notification's picture on R2 (uploaded from Admin → Notifications): r2/notify/<uuid>.jpg, nothing else. */
export const NOTIFY_IMAGE = /^r2\/notify\/[0-9a-f-]{36}\.jpg$/;
// the picture column came after the table (workers/data/src/store.ts makes it in new databases); added once per worker
// copy, and the "duplicate column" error after the first time is expected
let imageCol = false;
export async function announceImageCol() { if (!imageCol) { await d1Run("ALTER TABLE announcements ADD COLUMN image TEXT").catch(() => {}); imageCol = true; } }

const DAY = 20 * 3600_000; // "one a day": nobody gets two announcements within 20 hours

type Ann = { id: string; created_by: string | null; title: string; body: string; url: string; image?: string | null; audience: string; audience_label: string | null; status: string };
/** Sends a saved announcement now. Tests ("me") skip the daily limit and leave no trace in the stats. */
export async function sendAnnouncement(id: string) {
  // claim it, so two runs never send the same one
  const a = await d1One<Ann>("UPDATE announcements SET status = 'sending' WHERE id = ? AND status = 'scheduled' RETURNING *", [id]);
  if (!a) return { error: "Not waiting to be sent" };
  try {
    const aud = JSON.parse(a.audience) as Audience;
    const users = await audienceUsers(aud, a.created_by || undefined);
    const test = aud.type === "me";
    let allowed = users;
    if (!test && users.length) {
      const since = new Date(Date.now() - DAY).toISOString(); const recent = new Set<string>();
      for (let i = 0; i < users.length; i += 90) (await d1All<{ user_id: string }>(`SELECT user_id FROM announcement_log WHERE user_id IN (${marks(users.slice(i, i + 90))}) AND datetime(sent_at) >= datetime(?)`, [...users.slice(i, i + 90), since])).forEach((r) => recent.add(r.user_id));
      allowed = users.filter((u) => !recent.has(u));
    }
    const subs: Sub[] = [];
    for (let i = 0; i < allowed.length; i += 90) subs.push(...await d1All<Sub>(`SELECT endpoint, p256dh, auth, user_id FROM push_subs WHERE user_id IN (${marks(allowed.slice(i, i + 90))})`, allowed.slice(i, i + 90)));
    // the picture: Android and Chrome on Windows show it under the text; iPhones and Macs leave it out
    const image = a.image && NOTIFY_IMAGE.test(a.image) ? `/api/push/image?p=${encodeURIComponent(a.image)}` : undefined;
    const data = JSON.stringify({ title: a.title, body: a.body, url: a.url, image, tag: `announce-${a.id}`, aid: test ? null : a.id });
    const { ok, okUsers } = await blast(subs, data);
    if (!test && okUsers.size) {
      const us = [...okUsers];
      for (let i = 0; i < us.length; i += 40) await d1Run(`INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES ${us.slice(i, i + 40).map(() => "(?, ?)").join(",")}`, us.slice(i, i + 40).flatMap((u) => [a.id, u]));
    }
    await d1Run("UPDATE announcements SET status = 'sent', sent_at = ?, reached = ?, delivered = ?, skipped = ? WHERE id = ?", [now(), okUsers.size, ok, users.length - allowed.length, a.id]);
    if (!test && a.created_by) await logStaff(a.created_by, "sent notification", `${a.title} → ${a.audience_label || "Everyone"}`, a.id);
    return { reached: okUsers.size, delivered: ok, skipped: users.length - allowed.length };
  } catch (e) {
    await d1Run("UPDATE announcements SET status = 'failed' WHERE id = ?", [a.id]).catch(() => {});
    throw e;
  }
}

// ---- the daily notification (lib/digest.ts runs it once a day)
// One a day, and only when there is something to say: a student hears about new papers for a course they have
// actually saved or uploaded from, never a filler message. It shares announcement_log with the admin's own
// announcements, so "one a day" counts both — nobody gets two notifications in 20 hours.
export type DailyPick = { user_id: string; program: string; body: string; n: number };

/** New published papers in the last `hours`, per course, for the courses each subscribed student follows.
 *  `only`: one account, for an admin's test run — it also ignores the one-a-day limit, so a test is never swallowed. */
export async function dailyPicks(hours = 26, only?: string): Promise<DailyPick[]> {
  const since = new Date(Date.now() - hours * 3600_000).toISOString();
  const seen = only ? new Date(0).toISOString() : new Date(Date.now() - DAY).toISOString();
  if (only) return d1All<DailyPick>(
    `WITH mine AS (
       SELECT DISTINCT g.id program_id
       FROM (SELECT paper_id pid FROM saved_papers WHERE user_id = ?1 UNION SELECT id FROM papers WHERE origin = 'upload' AND published AND uploaded_by = ?1) x
       JOIN papers p ON p.id = x.pid JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id
     )
     SELECT ?1 user_id, g.name program, COALESCE(b.short_name, b.name) body, COUNT(*) n
     FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id
     WHERE p.published AND datetime(p.created_at) >= datetime(?2) AND g.id IN (SELECT program_id FROM mine) GROUP BY g.id ORDER BY n DESC`,
    [only, since],
  );
  return d1All<DailyPick>(
    `WITH mine AS (
       SELECT DISTINCT x.uid user_id, g.id program_id
       FROM (SELECT user_id uid, paper_id pid FROM saved_papers UNION SELECT uploaded_by, id FROM papers WHERE origin = 'upload' AND published AND uploaded_by IS NOT NULL) x
       JOIN papers p ON p.id = x.pid JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id
       WHERE x.uid IN (SELECT DISTINCT user_id FROM push_subs)
         AND x.uid NOT IN (SELECT user_id FROM announcement_log WHERE datetime(sent_at) >= datetime(?))
     ), fresh AS (
       SELECT g.id program_id, g.name program, COALESCE(b.short_name, b.name) body, COUNT(*) n
       FROM papers p JOIN subjects s ON s.id = p.subject_id JOIN programs g ON g.id = s.program_id JOIN bodies b ON b.id = g.body_id
       WHERE p.published AND datetime(p.created_at) >= datetime(?) GROUP BY g.id
     )
     SELECT m.user_id, f.program, f.body, f.n FROM mine m JOIN fresh f ON f.program_id = m.program_id
     ORDER BY m.user_id, f.n DESC`,
    [seen, since],
  );
}

/** Sends today's notification. Returns how many students heard something; 0 is a normal, quiet day. */
export async function dailyPush(only?: string) {
  let picks = await dailyPicks(26, only);
  // an admin's test has to show the real thing even on a quiet day, or it looks broken when it is merely silent
  if (!picks.length && only) picks = [{ user_id: only, program: "BCA", body: "SKMU", n: 9 }];
  if (!picks.length) return { reached: 0, delivered: 0, quiet: true };
  const best = new Map<string, DailyPick>(); // the busiest course wins: one message per student
  for (const p of picks) if (!best.has(p.user_id)) best.set(p.user_id, p);
  const users = [...best.keys()];
  const subs: Sub[] = [];
  for (let i = 0; i < users.length; i += 90) subs.push(...await d1All<Sub>(`SELECT endpoint, p256dh, auth, user_id FROM push_subs WHERE user_id IN (${marks(users.slice(i, i + 90))})`, users.slice(i, i + 90)));
  const id = `daily-${new Date().toISOString().slice(0, 10)}`;
  let reached = 0, delivered = 0, noSub = 0;
  // each student's message is their own, so they go out a student at a time rather than as one blast
  for (const u of users) {
    const p = best.get(u)!; const mine = subs.filter((s) => s.user_id === u);
    if (!mine.length) { noSub++; continue; } // notifications never switched on for this account, or the phone forgot
    const { title, body } = pushLine(p); // lib/voice: today's wording, so it never reads like the same robot twice
    const r = await blast(mine, JSON.stringify({ title, body, url: "/papers", tag: id }));
    delivered += r.ok; if (r.okUsers.size) { reached++; if (!only) await d1Run("INSERT OR IGNORE INTO announcement_log (announcement_id, user_id) VALUES (?, ?)", [id, u]); }
  }
  return { reached, delivered, noSub, students: users.length, quiet: false };
}

export async function sendDue() {
  const due = await d1All<{ id: string }>("SELECT id FROM announcements WHERE status = 'scheduled' AND datetime(send_at) <= datetime('now') ORDER BY send_at LIMIT 5");
  const out = []; for (const r of due) out.push(await sendAnnouncement(r.id).catch((e) => ({ error: (e as Error).message })));
  return out;
}
export { d1Batch };
