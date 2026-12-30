import { Bar, Page, HeroHold } from "@/components/Skeleton";
// shaped like the upload page: the yellow opening, the form card, and the two side cards (below it on narrow screens)
export default function Loading() {
  return <Page><HeroHold />
    <div className="upz"><Bar h={430} r={20} /><div className="upz-side"><Bar h={200} r={20} /><Bar h={150} r={20} /></div></div>
  </Page>;
}
