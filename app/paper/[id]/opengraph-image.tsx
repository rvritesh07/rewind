import { getPaper } from "@/lib/data";
import { bodyLabel, bodyProgram } from "@/lib/util";
import { Backdrop, Brand, jpeg, OG } from "@/lib/og";

// The picture WhatsApp / Telegram show when a paper link is shared: the home page sky, the paper's name in big
// letters on the left, and the top of an exam paper on the right.
export const size = OG;
export const contentType = "image/jpeg";
export const alt = "Previous year question paper on Rewind";

const ascii = (s: string) => s.replace(/[^\x20-\x7E–—·]/g, "").replace(/\s+/g, " ").trim(); // the preview fonts are Latin only

export default async function Image({ params }: { params: { id: string } }) {
  const p = await getPaper(params.id);
  const org = p ? ascii(bodyLabel("en", p)) : "Rewind";
  const prog = p && bodyProgram(org, p.program) !== org ? ascii(p.program) : "";
  const top = [org, prog].filter(Boolean).join(" · ");
  const subject = p ? ascii(p.subject) || "Question paper" : "Previous year question papers";
  const year = p ? String(p.year) : "";
  const session = p && p.variant && !/^main exam$/i.test(p.variant) ? ascii(p.variant).slice(0, 34) : "";
  const big = subject.length > 34 ? 52 : subject.length > 22 ? 64 : 80;
  const paperTop = p ? ascii(p.body).toUpperCase() : "QUESTION PAPER";
  return jpeg(
    <Backdrop>
      <div style={{ display: "flex", flexDirection: "column", padding: "54px 0 0 68px", width: 690 }}>
        <Brand size={40} />
        <div style={{ display: "flex", marginTop: 40, alignSelf: "flex-start", padding: "8px 18px", borderRadius: 999, background: "rgba(255,255,255,0.18)", border: "2px solid rgba(255,255,255,0.45)", fontSize: 26, fontWeight: 700 }}>{top}</div>
        <div style={{ display: "flex", marginTop: 18, fontFamily: "Serif", fontSize: big, lineHeight: 1.02, letterSpacing: -0.5, textShadow: "0 3px 18px rgba(8,30,80,0.45)" }}>{subject}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 6, fontFamily: "Serif", fontStyle: "italic", fontSize: 84, lineHeight: 1, color: "#FFE58A", textShadow: "0 3px 18px rgba(8,30,80,0.45)" }}>
          {year}{session && <span style={{ fontFamily: "Sans", fontStyle: "normal", fontSize: 26, fontWeight: 500, color: "rgba(255,255,255,0.92)" }}>{session}</span>}
        </div>
        <div style={{ display: "flex", marginTop: 22, alignSelf: "flex-start", padding: "11px 22px", borderRadius: 999, background: "#25D366", color: "#06301A", fontSize: 25, fontWeight: 700 }}>Question paper · Free PDF</div>
      </div>
      {/* the top of an exam paper */}
      <div style={{ position: "absolute", right: 70, top: 70, width: 380, height: 470, display: "flex", flexDirection: "column", background: "#FFFFFF", borderRadius: 14, padding: "28px 30px", transform: "rotate(4deg)", boxShadow: "0 30px 60px rgba(10,30,70,0.35)", color: "#16181D" }}>
        <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontFamily: "Sans", fontWeight: 700, fontSize: paperTop.length > 30 ? 15 : 19, letterSpacing: 1.5 }}>{paperTop.slice(0, 60)}</div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 8, fontFamily: "Serif", fontStyle: "italic", fontSize: 22, color: "#4B5877" }}>{(prog || "Examination") + (year ? ` · ${year}` : "")}</div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 10, fontFamily: "Serif", fontSize: subject.length > 24 ? 26 : 34, textAlign: "center", lineHeight: 1.1 }}>{subject.slice(0, 48)}</div>
        <div style={{ display: "flex", marginTop: 16, height: 2, background: "#16181D" }} />
        {[0.92, 0.78, 0.86, 0.6, 0.9, 0.7, 0.82, 0.55].map((w, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: i % 2 ? 9 : 16 }}>
            {i % 2 === 0 && <span style={{ fontFamily: "Sans", fontWeight: 700, fontSize: 15, color: "#16181D" }}>{i / 2 + 1}.</span>}
            <div style={{ display: "flex", height: 9, width: `${w * (i % 2 ? 100 : 88)}%`, borderRadius: 5, background: "#DCE3EE", marginLeft: i % 2 ? 22 : 0 }} />
          </div>))}
      </div>
    </Backdrop>,
  );
}
