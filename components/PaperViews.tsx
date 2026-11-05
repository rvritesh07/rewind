"use client";
import type { Paper } from "@/lib/types";
import type { PaperContent } from "@/lib/rebuild/types";
import PaperDoc from "./PaperDoc";

// Retyped paper first; papers with figures also carry the original pages (clean scan), one tap away.
// Printing / "Save as PDF" prints whichever view is open.
export function ScanDoc({ c }: { c: PaperContent }) {
  return (
    <div className="pdoc pd-scan">
      {(c.scan || []).map((s, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={s.src} width={s.w} height={s.h} alt={`Original paper, page ${i + 1}`} />
      ))}
    </div>
  );
}

// The original scan is kept (and shown to the admin in the Inbox) but hidden from visitors: they see the retyped paper.
export default function PaperViews({ p, c }: { p: Paper; c: PaperContent }) {
  return <PaperDoc p={p} c={c} />;
}
