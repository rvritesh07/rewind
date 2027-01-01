import { Bar, Page } from "@/components/Skeleton";
// shaped like the Plus page: the yellow opening, the two amounts over its edge and the button
export default function Loading() {
  return <Page><Bar h={330} r={26} style={{ marginTop: -16 }} />
    <div style={{ position: "relative", maxWidth: 608, margin: "-60px auto 0" }}><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}><Bar h={232} r={22} /><Bar h={232} r={22} /></div><Bar h={56} r={16} style={{ marginTop: 20 }} /></div></Page>;
}
