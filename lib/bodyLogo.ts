// Which bodies have a real logo (each the institution's own, from its Wikipedia page or, for the later ones, its official
// website's home page; 64px WebP in public/logos; the home page has the first 14 written in: components/sky/logos.ts),
// and a monogram for the rest. Bodies without an
// accurate logo stay on a monogram: UPSC and most state commissions use the State Emblem of India, which the law keeps
// for government use (TNPSC's seal carries it too), and the IIT-run exams' logos (GATE, JAM, JEE Advanced, UCEED, CEED)
// change with the IIT running them or carry the year.
import { AUTO_LOGOS } from "./bodyLogoAuto";

export const LOGO_NAMES: [string, string[]][] = [
  ["cbse", ["CBSE", "Central Board of Secondary Education"]],
  ["cisce", ["CISCE", "Council for the Indian School Certificate Examinations"]],
  ["ignou", ["IGNOU", "Indira Gandhi National Open University"]],
  ["du", ["University of Delhi"]],
  ["vit", ["VIT", "Vellore Institute of Technology - Andhra Pradesh"]],
  ["ru", ["RU", "Ranchi University"]],
  ["skmu", ["SKMU", "Sido Kanhu Murmu University"]],
  ["ku", ["KU", "Kolhan University"]],
  ["tnou", ["Tamil Nadu Open University, Chennai"]],
  ["uou", ["Uttarakhand Open University"]],
  ["npu", ["NPU", "Nilamber-Pitamber University"]],
  ["jut", ["JUT", "Jharkhand University of Technology"]],
  ["sndt", ["Smt. Nathibai Damodar Thackersey Women's University, Mumbai"]],
  ["bit", ["Birla Institute of Technology, Ranchi"]],
  // from the official websites (December 2026)
  ["bknmu", ["Bhakta Kavi Narsinh Mehta University"]],
  ["wbjeeb", ["WBJEEB", "West Bengal Joint Entrance Examinations Board"]],
  ["jac", ["JAC", "Jharkhand Academic Council"]],
  ["upmsp", ["UP Board", "Uttar Pradesh Madhyamik Shiksha Parishad"]],
  ["bseb", ["Bihar Board", "Bihar School Examination Board"]],
  ["utkal", ["Utkal University, Bhubaneswar"]],
  ["alagappa", ["Alagappa University, Alagappa Nagar, Karaikudi"]],
  ["nest", ["NEST", "National Entrance Screening Test"]],
  ["nta", ["JEE Main", "Joint Entrance Examination (Main)"]], // NTA's mark: it holds JEE Main
  // several spellings: the catalogue's name for this one was not to hand, and a miss only falls back to the monogram
  ["mgu", ["MGU", "MG University", "MG University Kerala", "Mahatma Gandhi University",
    "Mahatma Gandhi University, Kottayam", "Mahatma Gandhi University, Kerala"]],
];
const BY = new Map(LOGO_NAMES.flatMap(([k, ns]) => ns.map((n) => [n, k] as const)));
/** The logo's key (its file is /logos/<key>.webp), by short name or full name; undefined when there is none. */
// The curated list above is checked first — those were chosen by hand and are the institution's real mark. After it,
// the logos scripts/logos.ts collected from each institution's own website, so a new board or university arrives with
// its own icon instead of a monogram and nobody has to add one by hand.
export const logoKey = (short?: string | null, full?: string | null) =>
  BY.get(short || "") || BY.get(full || "") || AUTO_LOGOS[short || ""] || AUTO_LOGOS[full || ""];

const STOP = new Set(["of", "and", "the", "for", "in", "smt.", "&"]);
/** Two to five letters for a body without a logo: "UPSC", "JEE" (JEE Main), "KPSC" (Kerala PSC), "AU" (Alagappa University). */
export function monogram(short: string): string {
  const name = short.split(",")[0].trim(), flat = name.replace(/\s+/g, "");
  if (flat.length <= 5) return flat.toUpperCase();
  const w = name.split(/[\s()-]+/).filter((x) => x && !STOP.has(x.toLowerCase()));
  if (/^[A-Z]{2,6}$/.test(w[0] || "")) return w[0];
  const mix = w.map((x) => (/^[A-Z]{2,}$/.test(x) ? x : x[0].toUpperCase())).join(""); // Kerala PSC → KPSC
  if (mix.length <= 5 && mix.length > w.length) return mix;
  return w.slice(0, 3).map((x) => x[0].toUpperCase()).join("");
}
