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
