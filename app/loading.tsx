import Rewi from "@/components/Rewi";
// Shown while the next page loads. It fades in only after a short moment, so fast loads never flash it.
export default function Loading() {
  return <div className="rw-loading" role="status" aria-label="Loading"><Rewi name="loading" width={140} /></div>;
}
