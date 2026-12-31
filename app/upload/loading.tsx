import { Bar, Page, HeroHold } from "@/components/Skeleton";
import "@/components/studentUpload.css";
// shaped like the upload page: the yellow panel, and the two cards under it
export default function Loading() {
  return <Page><HeroHold /><div className="su-below"><Bar h={260} r={20} /><Bar h={260} r={20} /></div></Page>;
}
