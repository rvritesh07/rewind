import { Bar, Page } from "@/components/Skeleton";
// shaped like the Plus page: the sky strip, the headline, the two plans side by side and the button
export default function Loading() {
  return <Page narrow><Bar h={124} r={22} /><div style={{ display: "grid", justifyItems: "center", gap: 10, margin: "18px 0" }}><Bar w={240} h={30} r={10} /><Bar w={280} h={26} r={99} /></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}><Bar h={130} r={20} /><Bar h={130} r={20} /></div><Bar h={52} r={16} style={{ marginTop: 14 }} /></Page>;
}
