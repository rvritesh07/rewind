import webpush from "web-push";
import { adminClient } from "@/lib/supabaseAdmin";
import { SITE } from "@/lib/site";

// Web Push keys: made here the first time they're needed and kept only in the database (private schema).
type Keys = { public_key: string; private_key: string; hook_key: string; site_url: string };
let cached: Keys | null = null;
export async function pushKeys(origin?: string): Promise<Keys> {
  if (cached) return cached;
  const sb = adminClient();
  let { data } = await sb.rpc("push_keys");
  if (!data?.length) {
    const k = webpush.generateVAPIDKeys();
    await sb.rpc("push_keys_init", { pub: k.publicKey, priv: k.privateKey, site: (/^https:/.test(SITE.url) ? SITE.url : origin || SITE.url).replace(/\/$/, "") });
    ({ data } = await sb.rpc("push_keys"));
  }
  if (!data?.length) throw new Error("push keys unavailable");
  return (cached = data[0] as Keys);
}

type Payload = { user_id: string; kind: string; title: string | null; detail: string | null; paper_id: string | null; rank_week: number | null };
// Short and plain: one line saying what happened, one line saying which paper.
export function message(p: Payload) {
  const what = [p.title, p.detail].filter(Boolean).join(" · ") || "Your paper";
  if (p.kind === "published") return { title: "Your paper is published", body: p.rank_week ? `${what}\nYou're #${p.rank_week} this week` : what, url: p.paper_id ? `/paper/${p.paper_id}` : "/leaderboard", lb: true };
  if (p.kind === "duplicate") return { title: "Already on Rewind", body: `${what} was already here. Thanks!`, url: p.paper_id ? `/paper/${p.paper_id}` : "/upload", lb: false };
  if (p.kind === "improved") return { title: "Thanks for the clearer copy", body: `${what} now uses your upload.`, url: p.paper_id ? `/paper/${p.paper_id}` : "/", lb: false };
  return { title: "Couldn't publish your paper", body: `${p.title || "Your upload"} — try a clear, full-page copy.`, url: "/upload", lb: false };
}

export async function sendNotice(id: string) {
  const sb = adminClient(); const k = await pushKeys();
  const { data: p } = await sb.rpc("push_payload", { nid: id }); if (!p) return { sent: 0 };
  const pl = p as Payload; const m = message(pl);
  const { data: subs } = await sb.from("push_subs").select("endpoint,p256dh,auth").eq("user_id", pl.user_id);
  webpush.setVapidDetails(`${k.site_url}/about`, k.public_key, k.private_key);
  const data = JSON.stringify({ ...m, tag: `notice-${id}`, paper: pl.paper_id });
  let sent = 0;
  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 7 * 86400, urgency: "normal" });
      sent++; await sb.from("push_subs").update({ last_ok: new Date().toISOString() }).eq("endpoint", s.endpoint);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); // notifications turned off on that phone
    }
  }));
  return { sent };
}

type Sub = { endpoint: string; p256dh: string; auth: string; user_id: string };
/** Sends one message to many phones, 25 at a time. Phones that turned notifications off are forgotten. */
async function blast(subs: Sub[], data: string) {
  const sb = adminClient(); const k = await pushKeys();
  webpush.setVapidDetails(`${k.site_url}/about`, k.public_key, k.private_key);
  let ok = 0; const gone: string[] = []; const okUsers = new Set<string>();
  for (let i = 0; i < subs.length; i += 25) {
    await Promise.all(subs.slice(i, i + 25).map(async (s) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 2 * 86400, urgency: "normal" }); ok++; okUsers.add(s.user_id); }
      catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) gone.push(s.endpoint); }
    }));
  }
  if (gone.length) await sb.from("push_subs").delete().in("endpoint", gone);
  return { ok, okUsers };
}

export type Audience = { type: "all" | "body" | "program" | "me"; id?: string };
export async function audienceUsers(aud: Audience, me?: string): Promise<string[]> {
  const { data } = await adminClient().rpc("announcement_users", { aud, me: me || null });
  return ((data || []) as { user_id: string }[]).map((r) => r.user_id);
}

const DAY = 20 * 3600_000; // "one a day": nobody gets two announcements within 20 hours

/** Sends a saved announcement now. Tests ("me") skip the daily limit and leave no trace in the stats. */
export async function sendAnnouncement(id: string) {
  const sb = adminClient();
  // claim it, so two runs never send the same one
  const { data: a } = await sb.from("announcements").update({ status: "sending" }).eq("id", id).in("status", ["scheduled"]).select("*").maybeSingle();
  if (!a) return { error: "Not waiting to be sent" };
  try {
    const users = await audienceUsers(a.audience as Audience, a.created_by);
    const test = (a.audience as Audience).type === "me";
    let allowed = users;
    if (!test && users.length) {
      const since = new Date(Date.now() - DAY).toISOString(); const recent = new Set<string>();
      for (let i = 0; i < users.length; i += 500) {
        const { data } = await sb.from("announcement_log").select("user_id").in("user_id", users.slice(i, i + 500)).gte("sent_at", since);
        (data || []).forEach((r) => recent.add(r.user_id));
      }
      allowed = users.filter((u) => !recent.has(u));
    }
    const subs: Sub[] = [];
    for (let i = 0; i < allowed.length; i += 500) {
      const { data } = await sb.from("push_subs").select("endpoint,p256dh,auth,user_id").in("user_id", allowed.slice(i, i + 500));
      subs.push(...((data || []) as Sub[]));
    }
    const data = JSON.stringify({ title: a.title, body: a.body, url: a.url, tag: `announce-${a.id}`, aid: test ? null : a.id });
    const { ok, okUsers } = await blast(subs, data);
    if (!test && okUsers.size) {
      const rows = [...okUsers].map((u) => ({ announcement_id: a.id, user_id: u }));
      for (let i = 0; i < rows.length; i += 500) await sb.from("announcement_log").insert(rows.slice(i, i + 500));
    }
    await sb.from("announcements").update({ status: "sent", sent_at: new Date().toISOString(), reached: okUsers.size, delivered: ok, skipped: users.length - allowed.length }).eq("id", a.id);
    return { reached: okUsers.size, delivered: ok, skipped: users.length - allowed.length };
  } catch (e) {
    await sb.from("announcements").update({ status: "failed" }).eq("id", a.id);
    throw e;
  }
}

export async function sendDue() {
  const { data } = await adminClient().from("announcements").select("id").eq("status", "scheduled").lte("send_at", new Date().toISOString()).order("send_at").limit(5);
  const out = []; for (const r of data || []) out.push(await sendAnnouncement(r.id).catch((e) => ({ error: (e as Error).message })));
  return out;
}
