import "server-only";
// Link-preview pictures (WhatsApp, Telegram, Instagram, X), in the home page's look: the yellow panel with its fine
// dither, dark ink words, white paper sheets rising from the foot. Flat colours keep the file small even as PNG
// (WhatsApp skips previews whose picture is too heavy).
import { ImageResponse } from "next/og";
import * as A from "./ogAssets";

export const OG = { width: 1200, height: 630 };
const buf = (b64: string) => Buffer.from(b64, "base64");
export const img = (b64: string, mime: string) => `data:${mime};base64,${b64}`;
export const fonts = () => [
  { name: "Sans", data: buf(A.geistSansLatin500Normal), weight: 500 as const, style: "normal" as const },
  { name: "Sans", data: buf(A.geistSansLatin700Normal), weight: 700 as const, style: "normal" as const },
  { name: "Logo", data: buf(A.bricolageGrotesqueLatin800Normal), weight: 800 as const, style: "normal" as const },
];

/** The "rewind." mark, same drawing as the site header (yellow tile, red dot). */
export function Brand({ size = 44, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.3) }}>
      <svg width={size} height={size} viewBox="0 0 40 40">
        <rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="#16181D" />
        <rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" strokeWidth="2.6" />
        <path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div style={{ display: "flex", fontFamily: "Logo", fontWeight: 800, fontSize: size * 0.82, color, letterSpacing: -1.5 }}>rewind<span style={{ color: "#F2685B" }}>.</span></div>
    </div>
  );
}

/** "Follow @rewindpyq on Instagram", with the camera glyph drawn in one colour. */
export function Insta({ size = 24 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.45), fontSize: size, fontWeight: 500, color: C.ink }}>
      <svg width={size * 1.25} height={size * 1.25} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="2" strokeLinecap="round">
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.3" /><circle cx="17.4" cy="6.6" r="0.6" fill={C.ink} />
      </svg>
      <span style={{ display: "flex", gap: "0.28em" }}><span>Follow</span><b style={{ fontWeight: 700 }}>@rewindpyq</b><span>on Instagram</span></span>
    </div>
  );
}

type Img = { input: (s: ReadableStream) => { output: (o: { format: string; quality?: number }) => Promise<{ response: () => Response }> } };
const imagesBinding = () => (globalThis as unknown as Record<symbol, { env?: { IMAGES?: Img } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.IMAGES;
/** Render and hand back as a small JPEG (a paper's real first page is a photo, heavy as PNG): made by sharp (Vercel,
 *  local) or by Cloudflare Images (the site's IMAGES binding); with neither, it goes out as PNG. */
export async function jpeg(build: () => React.ReactElement) {
  const cache = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";
  const png = () => new ImageResponse(build(), { ...OG, fonts: fonts() });
  const out = (body: BodyInit | null, type: string) => new Response(body, { headers: { "content-type": type, "cache-control": cache } });
  const sharp = await import("sharp").then((m) => m.default).catch(() => null);
  if (sharp) try { return out(new Uint8Array(await sharp(Buffer.from(await png().arrayBuffer())).jpeg({ quality: 82, mozjpeg: true }).toBuffer()), "image/jpeg"); } catch { /* next way */ }
  const images = imagesBinding();
  if (images) try { return out((await images.input(png().body!).output({ format: "image/jpeg", quality: 82 })).response().body, "image/jpeg"); } catch { /* next way */ }
  return out(png().body, "image/png");
}

// the home page's colours (app/rewind.css)
export const C = { sun: "#FFD43B", ink: "#16181D", ink2: "#4A4D56", ink3: "#6D7079", line: "#D3CFC5", rule: "#ECE9E1" };

/** A paper sheet with its header set in type and ruled lines: white, an ink edge, rising from the picture's foot. */
export function Sheet({ head, sub, title, style }: { head: string; sub: string; title: string; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", position: "absolute", bottom: -4, background: "#FFFFFF", border: `2.5px solid ${C.ink}`, borderRadius: "20px 20px 0 0", padding: "26px 26px 0", overflow: "hidden", color: C.ink, ...style }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontWeight: 700, fontSize: head.length > 30 ? 14 : 16, letterSpacing: 1.2 }}>{head.slice(0, 60)}</div>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 6, fontSize: 16, color: C.ink2 }}>{sub}</div>
            <div style={{ display: "flex", justifyContent: "center", textAlign: "center", marginTop: 10, fontWeight: 700, fontSize: title.length > 24 ? 20 : 24, lineHeight: 1.15 }}>{title.slice(0, 48)}</div>
            <div style={{ display: "flex", width: "100%", marginTop: 16, height: 2, background: C.line }} />
            {[0.92, 0.74, 0.86, 0.6, 0.9, 0.7, 0.82, 0.56, 0.88, 0.64].map((w, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: i % 2 ? 10 : 18 }}>
                {i % 2 === 0 && <span style={{ fontWeight: 700, fontSize: 14 }}>{i / 2 + 1}.</span>}
                <div style={{ display: "flex", height: 7, width: `${w * (i % 2 ? 100 : 88)}%`, borderRadius: 4, background: C.rule, marginLeft: i % 2 ? 20 : 0 }} />
              </div>))}
          </div>
    </div>
  );
}

/** One of the home page's newest-paper cards, big: a small top line, the real top of page 1 (or its header set in
 *  type), then the subject and its course. It rises from the picture's foot, which cuts it off. */
export function Cover({ src, year, board, subject, course, style }: { src?: string; year: string; board: string; subject: string; course: string; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", position: "absolute", bottom: -4, background: "#FFFFFF", border: `2.5px solid ${C.ink}`, borderRadius: "22px 22px 0 0", padding: "28px 30px 0", color: C.ink, ...style }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, fontWeight: 500, color: C.ink3 }}><span>Question paper</span><span>{year}</span></div>
      <div style={{ display: "flex", marginTop: 18, height: 248, border: `1.5px solid ${C.rule}`, borderRadius: 8, overflow: "hidden", background: "#FFFFFF" }}>
        {src ? <img src={src} width={346} height={242} style={{ objectFit: "cover", objectPosition: "top" }} />
          : <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", padding: "0 24px", textAlign: "center", gap: 12 }}>
              <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>{board.toUpperCase().slice(0, 70)}</span>
              <span style={{ fontSize: 23, fontWeight: 700, lineHeight: 1.2 }}>{subject.toUpperCase().slice(0, 50)}</span>
            </div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", marginTop: 20, paddingTop: 20, borderTop: `1.5px solid ${C.line}`, gap: 8 }}>
        <span style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, letterSpacing: -0.6 }}>{subject.slice(0, 44)}</span>
        <span style={{ fontSize: 18, fontWeight: 500, color: C.ink2 }}>{course.slice(0, 40)}</span>
      </div>
    </div>
  );
}

/** The yellow panel every preview sits on, with the home page's fine white dither; `front` is drawn over the words. */
export function Page({ children, front }: { children: React.ReactNode; front?: React.ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Sans", color: C.ink, background: C.sun }}>
      <svg width="1200" height="630" style={{ position: "absolute", left: 0, top: 0 }}>
        <defs><pattern id="d" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#FFFFFF" fillOpacity="0.4" /></pattern></defs>
        <rect width="1200" height="630" fill="url(#d)" />
      </svg>
      {children}
      {front}
    </div>
  );
}
