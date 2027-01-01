import { Bar, Page, Rows, HeroHold } from "@/components/Skeleton";
export default function Loading() {
  return <Page><HeroHold /><div style={{ display: "flex", gap: 8, marginBottom: 16 }}><Bar w={90} h={36} r={999} /><Bar w={90} h={36} r={999} /></div><Rows n={8} /></Page>;
}
