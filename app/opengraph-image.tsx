import { Brand, C, jpeg, OG, Page, Sheet } from "@/lib/og";

// Preview picture for links to the site itself (the menu's "Share Rewind", or anyone pasting the address).
export const size = OG;
export const contentType = "image/jpeg";
export const alt = "Rewind — every previous year paper, in one place. Free.";

export default async function Image() {
  return jpeg((real) =>
    <Page real={real} front={<>
      {/* papers rising out of the grass, the way the search window rises on the home page */}
      <Sheet head="QUESTION PAPER" sub="Annual Examination" title="Mathematics" style={{ left: 850, top: 150, width: 300, height: 520, transform: "rotate(6deg)", boxShadow: "0 18px 40px rgba(14,40,90,0.10)" }} />
      <Sheet head="QUESTION PAPER" sub="Previous year · 2025" title="General Studies" style={{ left: 770, top: 110, width: 340, height: 560, boxShadow: "0 28px 60px rgba(14,40,90,0.18)" }} />
    </>}>
      <div style={{ display: "flex", flexDirection: "column", padding: "60px 0 0 72px", width: 740 }}>
        <Brand size={42} color={C.ink} />
        <div style={{ display: "flex", flexDirection: "column", marginTop: 96, fontSize: 74, fontWeight: 700, lineHeight: 1.02, letterSpacing: -2.5 }}>
          <span>Every PYQ paper,</span>
          <span>in one place.</span>
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 25, fontWeight: 500, color: "#3E4A66" }}>Boards · Entrance exams · Universities · Govt jobs</div>
      </div>
    </Page>,
  );
}
