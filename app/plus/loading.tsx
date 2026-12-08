import { Bar, Page } from "@/components/Skeleton";
// shaped like the Plus page: the headline, the perk chips, the plans and the button
export default function Loading() {
  return <Page narrow><div style={{ display: "grid", justifyItems: "center", gap: 12, margin: "8px 0 20px" }}><Bar w={260} h={34} r={10} /><Bar w={300} h={28} r={99} /></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}><Bar h={130} r={20} /><Bar h={130} r={20} /></div><Bar h={52} r={16} style={{ marginTop: 14 }} /></Page>;
}
