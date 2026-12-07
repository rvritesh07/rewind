import { Brand, C, Insta, jpeg, OG, Page, Sheet } from "@/lib/og";

// Preview picture for links to the site itself (the menu's "Share Rewind", or anyone pasting the address): the home
// page's hero in small — the headline on the yellow panel, papers rising from its foot.
export const size = OG;
export const contentType = "image/jpeg";
export const alt = "Rewind — every previous year paper, in one place. Free.";

const SHEETS = [
  { head: "CBSE", sub: "Class 12 · 2025", title: "Mathematics" },
  { head: "JEE MAIN", sub: "Session 1 · 2025", title: "Physics" },
  { head: "UNIVERSITY", sub: "B.Com · Sem 3", title: "Cost Accounting" },
  { head: "SSC CGL", sub: "Tier 1 · 2024", title: "General Studies" },
  { head: "NEET UG", sub: "2025", title: "Biology" },
];

export default async function Image() {
  return jpeg(() =>
    <Page front={SHEETS.map((s, i) => <Sheet key={i} {...s} style={{ left: 40 + i * 228, width: 208, height: [190, 214, 236, 214, 190][i] }} />)}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", paddingTop: 52 }}>
        <Brand size={40} color={C.ink} />
        <div style={{ display: "flex", marginTop: 44, fontSize: 70, fontWeight: 700, lineHeight: 1.02, letterSpacing: -2.5, textAlign: "center" }}>Every PYQ paper, in one place.</div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 26, fontWeight: 500, color: C.ink2 }}>Boards · Entrance exams · Universities · Govt jobs. Free.</div>
        <div style={{ display: "flex", marginTop: 26 }}><Insta size={22} /></div>
      </div>
    </Page>,
  );
}
