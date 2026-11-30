import { CardGrid, Page, Title } from "@/components/Skeleton";
/** The info pages' loading shape (About, Contact, Privacy, Terms, Removal, Support): title, a line, cards. */
export default function InfoLoading() { return <Page><Title /><CardGrid n={4} /></Page>; }
