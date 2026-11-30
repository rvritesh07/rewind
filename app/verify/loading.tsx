import { Bar, Page } from "@/components/Skeleton";
export default function Loading() { return <Page narrow><div className="skl-card" style={{ maxWidth: 420, margin: "40px auto", alignItems: "center", padding: 28 }}><Bar w={180} h={24} /><Bar w="90%" /><Bar w="70%" /><Bar h={64} r={12} /></div></Page>; }
