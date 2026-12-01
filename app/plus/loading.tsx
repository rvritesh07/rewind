import { CardGrid, Page, Title } from "@/components/Skeleton";
// While this page loads: a title and cards, fading in after a short moment.
export default function Loading() { return <Page><Title /><CardGrid n={6} /></Page>; }
