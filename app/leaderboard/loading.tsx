import { Bar, Page, Rows, Title } from "@/components/Skeleton";
export default function Loading() {
  return <Page><Title /><div style={{ display: "flex", gap: 8, marginBottom: 16 }}><Bar w={90} h={36} r={999} /><Bar w={90} h={36} r={999} /><Bar w={90} h={36} r={999} /></div><Rows n={8} /></Page>;
}
