// Turns a few words into a poster for a weekly email (Admin → Emails → New), drawn in the browser: 1200 × 1400, the same
// shape as the ready-made ones. Each style also names the email's colours, so the picture runs into the page around it.
export type Look = { bg: string; ink: string; btn: string; btnInk: string };
type Draw = (c: CanvasRenderingContext2D, big: string, small: string, f: Fonts) => void;
type Fonts = { sans: string; heavy: string; serif: string };
const W = 1200, H = 1400;

/** The words broken into lines at the biggest size that fits the box. */
function fit(c: CanvasRenderingContext2D, text: string, font: (px: number) => string, w: number, h: number, max: number, lead: number) {
  for (let px = max; ; px -= 4) {
    c.font = font(px); const lines: string[] = []; let wide = false;
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(" ")) { const t = line ? `${line} ${word}` : word; if (line && c.measureText(t).width > w) { lines.push(line); line = word; } else line = t; if (c.measureText(word).width > w) wide = true; }
      lines.push(line);
    }
    if ((!wide && lines.length * px * lead <= h) || px <= 28) return { px, lines, high: lines.length * px * lead };
  }
}
type Box = { x: number; y: number; w: number; h: number; max: number; lead?: number; align?: CanvasTextAlign; middle?: boolean };
function put(c: CanvasRenderingContext2D, text: string, font: (px: number) => string, b: Box) {
  const lead = b.lead ?? 1.02, r = fit(c, text, font, b.w, b.h, b.max, lead);
  c.textAlign = b.align || "left"; c.textBaseline = "middle";
  const x = b.align === "center" ? b.x + b.w / 2 : b.x; let y = b.y + (b.middle ? (b.h - r.high) / 2 : 0) + (r.px * lead) / 2;
  for (const l of r.lines) { c.fillText(l, x, y); y += r.px * lead; }
  return y - (r.px * lead) / 2;
}
const fill = (c: CanvasRenderingContext2D, s: string | CanvasGradient) => { c.fillStyle = s; c.fillRect(0, 0, W, H); };
const spaced = (c: CanvasRenderingContext2D, v: string) => { (c as unknown as { letterSpacing: string }).letterSpacing = v; }; // older phones ignore it

export const STYLES: { id: string; name: string; look: Look; draw: Draw }[] = [
  { id: "loud", name: "Loud", look: { bg: "#FFD43B", ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF" }, draw: (c, big, small, f) => {
    fill(c, "#FFD43B"); c.fillStyle = "#FFFFFF88"; for (let y = 1010; y < H; y += 28) for (let x = 14; x < W; x += 28) { c.beginPath(); c.arc(x, y, 2 + ((y - 1010) / 390) * 6, 0, 7); c.fill(); }
    c.fillStyle = "#16181D"; spaced(c, "-5px"); const y = put(c, big, (p) => `800 ${p}px ${f.heavy}`, { x: 80, y: 90, w: 1040, h: 860, max: 260, lead: 0.95 }); spaced(c, "0px");
    put(c, small, (p) => `600 ${p}px ${f.sans}`, { x: 84, y: y + 50, w: 1000, h: 220, max: 50, lead: 1.35 }); } },
  { id: "cinema", name: "Cinema", look: { bg: "#1B0605", ink: "#FBEBD0", btn: "#E2452F", btnInk: "#FFFFFF" }, draw: (c, big, small, f) => {
    const g = c.createRadialGradient(600, 560, 0, 600, 560, 900); g.addColorStop(0, "#C22B1C"); g.addColorStop(0.62, "#5B0E0A"); g.addColorStop(1, "#1B0605"); fill(c, g);
    const b = c.createLinearGradient(0, 1050, 0, H); b.addColorStop(0, "#1B060500"); b.addColorStop(1, "#1B0605"); fill(c, b);
    c.fillStyle = "#FBEBD0"; c.shadowColor = "#0008"; c.shadowBlur = 50; put(c, big.toUpperCase(), (p) => `800 ${p}px ${f.heavy}`, { x: 80, y: 150, w: 1040, h: 780, max: 300, lead: 0.94, align: "center", middle: true }); c.shadowBlur = 0;
    put(c, small, (p) => `600 ${p}px ${f.sans}`, { x: 120, y: 990, w: 960, h: 170, max: 46, lead: 1.35, align: "center" });
    spaced(c, "10px"); c.fillStyle = "#D9A98A"; put(c, "IN EXAM HALLS SOON", (p) => `600 ${p}px ${f.sans}`, { x: 100, y: 1250, w: 1000, h: 60, max: 28, align: "center" }); spaced(c, "0px"); } },
  { id: "note", name: "Notebook", look: { bg: "#F7D9D3", ink: "#3A1712", btn: "#C6362B", btnInk: "#FFFFFF" }, draw: (c, big, small, f) => {
    fill(c, "#F7D9D3"); c.save(); c.translate(600, 700); c.rotate(0.022); c.translate(-600, -700); c.shadowColor = "#7A2E2255"; c.shadowBlur = 60; c.shadowOffsetY = 26; c.fillStyle = "#FFFEFA"; c.fillRect(100, 90, 1000, 1220); c.shadowColor = "#0000";
    c.fillStyle = "#A9C7E6"; for (let y = 230; y < 1300; y += 92) c.fillRect(100, y, 1000, 3); c.fillStyle = "#EE8888"; c.fillRect(220, 90, 4, 1220);
    c.fillStyle = "#1C1C22"; const y = put(c, big, (p) => `italic 400 ${p}px ${f.serif}`, { x: 270, y: 150, w: 780, h: 780, max: 190, lead: 1.04 }); c.fillStyle = "#C6362B"; put(c, small, (p) => `italic 400 ${p}px ${f.serif}`, { x: 270, y: y + 40, w: 780, h: 250, max: 62, lead: 1.25 }); c.restore(); } },
  { id: "sunset", name: "Sunset", look: { bg: "#FFC24A", ink: "#5B1A05", btn: "#8E2408", btnInk: "#FFFFFF" }, draw: (c, big, small, f) => {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#F0441F"); g.addColorStop(0.55, "#FF8A2B"); g.addColorStop(1, "#FFC24A"); fill(c, g);
    c.fillStyle = "#FFE27A"; c.beginPath(); c.arc(600, 1030, 230, Math.PI, 0); c.fill(); c.fillStyle = "#FFFFFF55"; for (let i = 0; i < 4; i++) c.fillRect(300 + i * 40, 1060 + i * 44, 600 - i * 80, 12);
    c.fillStyle = "#FFFFFF"; spaced(c, "-4px"); const y = put(c, big, (p) => `700 ${p}px ${f.sans}`, { x: 90, y: 100, w: 1020, h: 520, max: 200, lead: 1, align: "center" }); spaced(c, "0px"); put(c, small, (p) => `600 ${p}px ${f.sans}`, { x: 140, y: y + 24, w: 920, h: 130, max: 44, lead: 1.35, align: "center" }); } },
  { id: "board", name: "Scoreboard", look: { bg: "#0F3D2A", ink: "#F4F1E4", btn: "#FFD43B", btnInk: "#16181D" }, draw: (c, big, small, f) => {
    fill(c, "#0F3D2A"); c.fillStyle = "#07150F"; c.strokeStyle = "#E9E3CB"; c.lineWidth = 14; c.beginPath(); c.roundRect(64, 90, 1072, 900, 22); c.fill(); c.stroke();
    c.fillStyle = "#FFD43B"; put(c, big.toUpperCase(), (p) => `800 ${p}px ${f.heavy}`, { x: 130, y: 150, w: 940, h: 780, max: 250, lead: 1, middle: true });
    c.fillStyle = "#F4F1E4"; put(c, small, (p) => `600 ${p}px ${f.sans}`, { x: 70, y: 1050, w: 1060, h: 260, max: 52, lead: 1.35 }); } },
  { id: "sticker", name: "Sticker", look: { bg: "#FF5A7A", ink: "#2B0710", btn: "#2B0710", btnInk: "#FFFFFF" }, draw: (c, big, small, f) => {
    fill(c, "#FF5A7A"); c.strokeStyle = "#FF7F98"; c.lineWidth = 46; for (let i = -14; i < 14; i++) { c.beginPath(); c.moveTo(i * 130, 0); c.lineTo(i * 130 + 1400, 1400); c.stroke(); }
    c.save(); c.translate(600, 560); c.rotate(-0.055); c.shadowColor = "#2B071055"; c.shadowBlur = 50; c.shadowOffsetY = 24; c.fillStyle = "#FFFFFF"; c.beginPath(); c.roundRect(-500, -420, 1000, 780, 80); c.fill(); c.beginPath(); c.moveTo(-280, 340); c.lineTo(-330, 520); c.lineTo(-90, 350); c.fill(); c.shadowColor = "#0000";
    c.fillStyle = "#2B0710"; spaced(c, "-4px"); put(c, big, (p) => `800 ${p}px ${f.heavy}`, { x: -430, y: -360, w: 860, h: 660, max: 220, lead: 0.98, align: "center", middle: true }); spaced(c, "0px"); c.restore();
    c.fillStyle = "#FFFFFF"; put(c, small, (p) => `700 ${p}px ${f.sans}`, { x: 100, y: 1130, w: 1000, h: 200, max: 52, lead: 1.3, align: "center", middle: true }); } },
];

/** Draws the words in a style. `size` below 1 is for previews. */
export async function drawPoster(style: string, big: string, small: string, size = 1): Promise<HTMLCanvasElement> {
  const v = getComputedStyle(document.documentElement), fam = (n: string, rest: string) => [v.getPropertyValue(n).trim(), v.getPropertyValue("--nf-mukta").trim(), rest].filter(Boolean).join(",");
  const f = { sans: fam("--nf-inter", "sans-serif"), heavy: fam("--nf-bricolage", "sans-serif"), serif: fam("--nf-instrument", "serif") };
  await Promise.all([`800 40px ${f.heavy}`, `600 40px ${f.sans}`, `italic 400 40px ${f.serif}`].map((x) => document.fonts.load(x, big + small).catch(() => []))); // a canvas doesn't wait for fonts on its own
  const cv = document.createElement("canvas"); cv.width = W * size; cv.height = H * size; const c = cv.getContext("2d")!; c.scale(size, size);
  (STYLES.find((s) => s.id === style) || STYLES[0]).draw(c, big.trim() || " ", small.trim(), f); return cv;
}

/** A picture of the admin's own, at most 1200 wide, and an email colour taken from its bottom edge so it runs on. */
export async function ownPoster(file: File): Promise<{ canvas: HTMLCanvasElement; look: Look }> {
  const bm = await createImageBitmap(file), w = Math.min(W, bm.width), h = Math.round(bm.height * (w / bm.width));
  if (h > w * 2.2) { bm.close(); throw new Error("That picture is too tall. Use one up to about twice as tall as it is wide."); }
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.drawImage(bm, 0, 0, w, h); bm.close();
  const px = c.getImageData(0, h - 4, w, 4).data, sum = [0, 0, 0]; for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
  const rgb = sum.map((x) => Math.round(x / (px.length / 4))), dark = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 < 140, bg = `#${rgb.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
  return { canvas, look: dark ? { bg, ink: "#FFFFFF", btn: "#FFD43B", btnInk: "#16181D" } : { bg, ink: "#16181D", btn: "#16181D", btnInk: "#FFFFFF" } };
}
export const toJpeg = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't make the picture."))), "image/jpeg", 0.85));
