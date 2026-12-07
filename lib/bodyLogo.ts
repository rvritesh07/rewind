// Which bodies have a real logo (each the institution's own, from its Wikipedia page, 64px WebP in public/logos; the home
// page has the same pictures written in: components/sky/logos.ts), and a monogram for the rest. Bodies without an
// accurate logo stay on a monogram: UPSC and most state commissions use the State Emblem of India, which the law keeps
// for government use, and the exams' (GATE, JEE…) logos change with the IIT running them.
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
];
const BY = new Map(LOGO_NAMES.flatMap(([k, ns]) => ns.map((n) => [n, k] as const)));
/** The logo's key (its file is /logos/<key>.webp), by short name or full name; undefined when there is none. */
export const logoKey = (short?: string | null, full?: string | null) => BY.get(short || "") || BY.get(full || "");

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
