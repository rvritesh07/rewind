import { Inter, Instrument_Serif, Source_Serif_4, Bricolage_Grotesque, Tinos, Noto_Serif_Devanagari, Mukta } from "next/font/google";

// The site's fonts, served from Rewind itself and preloaded with the page. Each has a fallback face sized to match
// its letters, so nothing on the page jumps when the real font arrives (it used to load late from Google and reflow).
// Used through CSS variables (--nf-…) wherever a font is named in the CSS.
export const inter = Inter({ subsets: ["latin"], variable: "--nf-inter", display: "swap" });
// headings and the sans text use Inter; the serifs only appear in a few places, so they load when used, not with every page
export const instrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--nf-instrument", display: "swap", preload: false });
export const sourceSerif = Source_Serif_4({ subsets: ["latin"], weight: ["500", "600", "700"], style: ["normal", "italic"], variable: "--nf-source-serif", display: "swap", preload: false });
export const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: "800", variable: "--nf-bricolage", display: "swap" });
// for retyped papers (exam-paper look) — only needed on paper pages, so not preloaded everywhere
export const tinos = Tinos({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--nf-tinos", display: "swap", preload: false });
export const notoDeva = Noto_Serif_Devanagari({ subsets: ["devanagari"], weight: ["400", "700"], variable: "--nf-noto-deva", display: "swap", preload: false });
export const mukta = Mukta({ subsets: ["devanagari"], weight: ["400", "600", "700"], variable: "--nf-mukta", display: "swap", preload: false });

export const fontVars = [inter, instrument, sourceSerif, bricolage, tinos, notoDeva, mukta].map((f) => f.variable).join(" ");
