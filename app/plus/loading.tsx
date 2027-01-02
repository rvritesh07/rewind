import { Bar, Page } from "@/components/Skeleton";
// shaped like the page: what it says, the two lengths and the button
export default function Loading() {
  return <Page><div style={{ maxWidth: 420, margin: "24px auto 0", display: "grid", gap: 10 }}><Bar h={44} r={12} style={{ marginBottom: 26 }} /><Bar h={64} r={16} /><Bar h={64} r={16} /><Bar h={54} r={27} style={{ marginTop: 10 }} /></div></Page>;
}
