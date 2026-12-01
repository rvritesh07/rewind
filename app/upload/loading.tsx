import { Bar, Page, Title } from "@/components/Skeleton";
// shaped like the upload page: the heading, the drop box, then the three "what happens next" steps
export default function Loading() {
  return <Page narrow><Title /><div className="skl-box" />
    <div style={{ display: "flex", gap: 12, marginTop: 18 }}>{[0, 1, 2].map((i) => <div key={i} style={{ flex: 1, display: "grid", gap: 8, justifyItems: "center" }}><Bar w={40} h={40} r={12} /><Bar w="70%" h={12} /></div>)}</div>
  </Page>;
}
