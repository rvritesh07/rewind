import { getPaper } from "@/lib/data";
import { bodyLabel, bodyProgram, seal } from "@/lib/util";
import { r2On, r2Signed } from "@/lib/r2";
import { Brand, C, Cover, img, Insta, jpeg, OG, Page } from "@/lib/og";

// The picture WhatsApp / Telegram show when a paper link is shared: the paper's name on the left, and on the right its
// card as the home page's hero draws it (the real top of page 1, or its header set in type when there's no picture yet).
export const size = OG;
export const contentType = "image/jpeg";
export const alt = "Previous year question paper on Rewind";

const ascii = (s: string) => s.replace(/[^\x20-\x7E–—·]/g, "").replace(/\s+/g, " ").trim(); // the preview fonts are Latin only
// the paper's card picture (drawn ahead of time, r2/thumbs/<id>.jpg), or nothing within a few seconds
async function firstPage(id: string) {
  if (!r2On()) return undefined;
  try {
    const r = await fetch(await r2Signed(`r2/thumbs/${id}.jpg`), { cache: "no-store", signal: AbortSignal.timeout(3500) });
    return r.ok ? img(Buffer.from(await r.arrayBuffer()).toString("base64"), "image/jpeg") : undefined;
  } catch { return undefined; }
}

export default async function Image({ params }: { params: { id: string } }) {
  const p = await getPaper(params.id);
  const org = p ? ascii(p.body_short || bodyLabel("en", p).split(",")[0]) : "Rewind PYQ";   // "Tamil Nadu Open University", not "…, Chennai"
  const prog = p && bodyProgram(org, p.program) !== org ? ascii(p.program) : "";
  // one line above the name: board · class, or the board alone when both don't fit
  const both = [org, prog].filter(Boolean).join(" · "); const top = both.length <= 44 ? both : org.length <= 44 ? org : `${org.slice(0, 42).trim()}…`;
  const subject = p ? ascii(p.subject) || "Question paper" : "Previous year question papers";
  const when = p ? [String(p.year), p.variant && !/^main exam$/i.test(p.variant) ? ascii(p.variant).slice(0, 30) : ""].filter(Boolean).join(" · ") : "";
  const big = subject.length > 40 ? 54 : subject.length > 24 ? 64 : 78;
  const src = p ? await firstPage(p.id) : undefined;
  return jpeg(() =>
    <Page front={<Cover src={src} year={p ? String(p.year) : "PYQ"} board={p ? ascii(p.body) : "Rewind PYQ"} subject={p ? subject : "Question papers"}
      course={p ? [seal(org, 12), prog, p.variant && !/^main exam$/i.test(p.variant) ? ascii(p.variant) : ""].filter(Boolean).join(" · ") : "Boards · Exams · Universities"}
      style={{ left: 760, top: 136, width: 410 }} />}>
      <div style={{ display: "flex", flexDirection: "column", padding: "60px 0 0 72px", width: 660 }}>
        <Brand size={38} color={C.ink} />
        <div style={{ display: "flex", marginTop: 70, fontSize: 26, fontWeight: 500, color: C.ink2 }}>{top}</div>
        <div style={{ display: "flex", marginTop: 12, fontSize: big, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2 }}>{subject.slice(0, 80)}</div>
        {when && <div style={{ display: "flex", marginTop: 12, fontSize: 32, fontWeight: 500, color: C.ink2 }}>{when}</div>}
      </div>
      <div style={{ display: "flex", position: "absolute", left: 72, bottom: 56 }}><Insta size={24} /></div>
    </Page>,
  );
}
