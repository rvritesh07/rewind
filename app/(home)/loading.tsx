import { Bar } from "@/components/Skeleton";
// Home's loading shape: the sky (the same picture, already on the phone after the first visit), the headline and the
// search window, so coming back Home never shows a blank page.
export default function Loading() {
  return (
    <main className="skl-home" role="status" aria-busy="true" aria-label="Loading">
      <div className="skl-sky"><div className="wrap"><Bar w="min(520px, 80%)" h={44} r={12} /><Bar w="min(360px, 60%)" h={44} r={12} style={{ marginTop: 10 }} /><div className="skl-search" /></div></div>
    </main>);
}
