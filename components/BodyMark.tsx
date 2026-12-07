// A board's, university's or exam's own logo where Rewind has an accurate one (lib/bodyLogo), else its monogram, in the
// tile's icon square. The logo is a 1–3 KB file, loaded only when the tile is near the screen.
import { logoKey, monogram } from "@/lib/bodyLogo";

export default function BodyMark({ short, full, size = 28 }: { short?: string | null; full?: string | null; size?: number }) {
  const k = logoKey(short, full);
  return k
    ? <img className="bm-logo" src={`/logos/${k}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" />
    : <span className="bm-mono" aria-hidden="true">{monogram(short || full || "")}</span>;
}
