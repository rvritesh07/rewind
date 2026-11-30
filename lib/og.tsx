import "server-only";
// Link-preview pictures (WhatsApp, Telegram, Instagram, X). They use the home page's own look: the painted sky, the
// grass and the student reading, with the site's serif headline. Rendered as PNG, then saved as JPEG so the file
// stays small — WhatsApp skips previews whose picture is too heavy.
import { ImageResponse } from "next/og";
import * as A from "./ogAssets";

export const OG = { width: 1200, height: 630 };
const buf = (b64: string) => Buffer.from(b64, "base64");
export const img = (b64: string, mime: string) => `data:${mime};base64,${b64}`;
export const fonts = () => [
  { name: "Serif", data: buf(A.instrumentSerifLatin400Normal), weight: 400 as const, style: "normal" as const },
  { name: "Serif", data: buf(A.instrumentSerifLatin400Italic), weight: 400 as const, style: "italic" as const },
  { name: "Sans", data: buf(A.geistSansLatin500Normal), weight: 500 as const, style: "normal" as const },
  { name: "Sans", data: buf(A.geistSansLatin700Normal), weight: 700 as const, style: "normal" as const },
  { name: "Logo", data: buf(A.bricolageGrotesqueLatin800Normal), weight: 800 as const, style: "normal" as const },
];
export const SKY = img(A.skyDay, "image/jpeg");
export const MEADOW = img(A.meadowDay, "image/png");

/** The yellow "rewind." mark, same drawing as the site header. */
export function Brand({ size = 44, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.3) }}>
      <svg width={size} height={size} viewBox="0 0 40 40">
        <rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="#16181D" />
        <rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" strokeWidth="2.6" />
        <path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div style={{ display: "flex", fontFamily: "Logo", fontWeight: 800, fontSize: size * 0.82, color, letterSpacing: -1.5 }}>rewind<span style={{ color: "#FFD43B" }}>.</span></div>
    </div>
  );
}

/** Render and hand back as a small JPEG. Where sharp can't load (Cloudflare Workers) the PNG goes out as it is. */
export async function jpeg(node: React.ReactElement) {
  const png = Buffer.from(await new ImageResponse(node, { ...OG, fonts: fonts() }).arrayBuffer());
  const cache = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(out), { headers: { "content-type": "image/jpeg", "cache-control": cache } });
  } catch { return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": cache } }); }
}

/** Shared backdrop: sky, a soft shade on the left so white text reads, grass along the bottom. */
export function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Sans", color: "#FFFFFF", background: "#5B93E6" }}>
      <img src={SKY} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(90deg, rgba(10,32,84,0.62) 0%, rgba(10,32,84,0.30) 48%, rgba(10,32,84,0) 75%)" }} />
      <img src={MEADOW} width={1200} height={280} style={{ position: "absolute", left: 0, bottom: -70 }} />
      {children}
    </div>
  );
}
