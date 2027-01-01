// A board's, university's or exam's own logo where Rewind has an accurate one (lib/bodyLogo), else its monogram, in the
// tile's icon square. The logo is a 1–3 KB file, loaded only when the tile is near the screen.
import { logoKey, monogram } from "@/lib/bodyLogo";
import Pic from "./Pic";

export default function BodyMark({ short, full, size = 28 }: { short?: string | null; full?: string | null; size?: number }) {
  const k = logoKey(short, full), mono = <Mono m={monogram(short || full || "")} />;
  return k
    ? <Pic className="bm-logo" src={`/logos/${k}.webp`} width={size} height={size} loading="lazy" decoding="async" lost={mono} />
    : mono;
}
// the size steps down with the length so KPSC or TNPSC stays on one line in the square
function Mono({ m }: { m: string }) {
  return <span className="bm-mono" data-n={Math.min(m.length, 6)} aria-hidden="true">{m}</span>;
}
