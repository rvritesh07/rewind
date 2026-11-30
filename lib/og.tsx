import "server-only";
// Link-preview pictures (WhatsApp, Telegram, Instagram, X), in the app's own look: the warm paper-white page, dark ink,
// one yellow accent, the real paper on a card. Flat colours keep the file small even as PNG (Cloudflare can't make
// JPEGs here) — WhatsApp skips previews whose picture is too heavy.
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

type Img = { input: (s: ReadableStream) => { output: (o: { format: string; quality?: number }) => Promise<{ response: () => Response }> } };
const imagesBinding = () => (globalThis as unknown as Record<symbol, { env?: { IMAGES?: Img } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.IMAGES;
/** Render and hand back as a small JPEG: the painted scene, made a JPEG by sharp (Vercel, local) or by Cloudflare
 *  Images (the site's IMAGES binding). With neither, the drawn scene goes out as PNG (flat shapes keep it ~100 KB; the
 *  painted one would be ~800 KB as PNG, too heavy for WhatsApp). */
export async function jpeg(build: (real: boolean) => React.ReactElement) {
  const cache = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";
  const png = (real: boolean) => new ImageResponse(build(real), { ...OG, fonts: fonts() });
  const out = (body: BodyInit | null, type: string) => new Response(body, { headers: { "content-type": type, "cache-control": cache } });
  const sharp = await import("sharp").then((m) => m.default).catch(() => null);
  if (sharp) try { return out(new Uint8Array(await sharp(Buffer.from(await png(true).arrayBuffer())).jpeg({ quality: 82, mozjpeg: true }).toBuffer()), "image/jpeg"); } catch { /* next way */ }
  const images = imagesBinding();
  if (images) try { return out((await images.input(png(true).body!).output({ format: "image/jpeg", quality: 82 })).response().body, "image/jpeg"); } catch { /* next way */ }
  return out(png(false).body, "image/png");
}

// the app's colours (globals.css, the "sky" look)
export const C = { bg: "#F6F4EE", card: "#FFFFFF", ink: "#141B34", ink2: "#545C73", ink3: "#8A90A2", line: "#E4E1D8", sun: "#FFD43B" };

/** A paper sheet on a card: the real first page when it has a picture, otherwise its typed header and ruled lines. */
export function Sheet({ src, head, sub, title, style }: { src?: string; head: string; sub: string; title: string; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", position: "absolute", background: C.card, borderRadius: 18, border: `1px solid ${C.line}`, boxShadow: "0 24px 60px rgba(20,27,52,0.12)", overflow: "hidden", ...style }}>
      {src ? <img src={src} width={style?.width as number} style={{ width: "100%" }} />
        : <div style={{ display: "flex", flexDirection: "column", padding: "34px 34px", color: C.ink }}>
            <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontWeight: 700, fontSize: head.length > 30 ? 15 : 18, letterSpacing: 1.4 }}>{head.slice(0, 60)}</div>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 8, fontSize: 18, color: C.ink2 }}>{sub}</div>
            <div style={{ display: "flex", justifyContent: "center", textAlign: "center", marginTop: 12, fontWeight: 700, fontSize: title.length > 24 ? 22 : 28, lineHeight: 1.15 }}>{title.slice(0, 48)}</div>
            <div style={{ display: "flex", marginTop: 18, height: 2, background: C.ink }} />
            {[0.92, 0.74, 0.86, 0.6, 0.9, 0.7, 0.82, 0.56, 0.88, 0.64].map((w, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: i % 2 ? 10 : 18 }}>
                {i % 2 === 0 && <span style={{ fontWeight: 700, fontSize: 15 }}>{i / 2 + 1}.</span>}
                <div style={{ display: "flex", height: 8, width: `${w * (i % 2 ? 100 : 88)}%`, borderRadius: 4, background: "#E9E6DE", marginLeft: i % 2 ? 22 : 0 }} />
              </div>))}
          </div>}
    </div>
  );
}

/** The page every preview sits on: the home page's painted sky and grass (its day scene), or, where a JPEG can't be
 *  made, a drawn sky with flat clouds and rolling grass. `front` sits between the sky and the grass, so a card rises
 *  out of the meadow the way the search window does on the home page. */
export const SKY = img(A.skyDay, "image/jpeg");
export const MEADOW = img(A.meadowDay, "image/png");
const full = { position: "absolute" as const, left: 0, top: 0, width: 1200, height: 630, display: "flex" };
// a flat cloud (a pill with three puffs)
const cloud = (left: number, top: number, k = 1, a = 0.92) => {
  const c = (x: number, y: number, r: number) => <div style={{ position: "absolute", left: x * k, top: y * k, width: r * 2 * k, height: r * 2 * k, borderRadius: 999, background: "#FFFFFF", display: "flex" }} />;
  return (
    <div style={{ position: "absolute", left, top, width: 260 * k, height: 110 * k, display: "flex", opacity: a }}>
      {c(30, 40, 38)}{c(80, 8, 52)}{c(150, 30, 40)}
      <div style={{ position: "absolute", left: 0, top: 70 * k, width: 260 * k, height: 40 * k, borderRadius: 999, background: "#FFFFFF", display: "flex" }} />
    </div>);
};
export function Page({ children, front, real = true }: { children: React.ReactNode; front?: React.ReactNode; real?: boolean }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Sans", color: C.ink, background: "#9CC6F2" }}>
      {real ? <>
        <img src={SKY} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        {/* a soft light wash behind the words, so dark text reads on the sky */}
        <div style={{ ...full, backgroundImage: "linear-gradient(90deg, rgba(240,247,255,0.78) 0%, rgba(240,247,255,0.5) 45%, rgba(240,247,255,0) 70%)" }} />
      </> : <>
        <div style={{ ...full, backgroundImage: "linear-gradient(180deg, #86BBF3 0%, #B9DAF8 42%, #E3F0FB 78%, #F1F7FC 100%)" }} />
        {cloud(470, 36, 0.8, 0.9)}{cloud(540, 420, 0.55, 0.7)}
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}><path d="M0 560 C 220 520, 420 545, 640 528 S 1020 500, 1200 520 L1200 630 L0 630 Z" fill="#A9D27A" /></svg>
      </>}
      {children}
      <div style={full}>{front}</div>
      {real ? <img src={MEADOW} width={1200} height={280} style={{ position: "absolute", left: 0, bottom: -96 }} />
        : <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
            <path d="M0 590 C 260 566, 520 600, 760 584 S 1080 560, 1200 574 L1200 630 L0 630 Z" fill="#7DB653" />
            <path d="M0 612 C 300 598, 640 620, 900 606 S 1140 598, 1200 604 L1200 630 L0 630 Z" fill="#69A443" />
          </svg>}
    </div>
  );
}
