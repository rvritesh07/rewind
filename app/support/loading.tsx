import { Page, Title } from "@/components/Skeleton";
// Support isn't an info page: its own shape (title, the donate box).
export default function Loading() { return <Page narrow><Title /><div className="skl-box" /></Page>; }
