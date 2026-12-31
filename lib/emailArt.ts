// Each email's drawing: which doodle, on what colour, and from which moment of its loop the GIF starts (`from`, 0 to 1:
// some inboxes show only the first frame). Made by scripts/email-gifs.ts into public/email/d/<name>.gif.
type Art = { draw: string; bg: string; from?: number; paint?: string; size?: number };
const SKY = "#CFE7FB", SUN = "#FFE9A3", MINT = "#CFECD6", PEACH = "#FFDCC8", SAND = "#F1E9DA";
const art = <K extends string>(a: Record<K, Art>) => a;
export const ART = art({
  // account
  door: { draw: "door", bg: SKY, from: .4 }, stamp: { draw: "govt", bg: SKY, from: .5 }, lock: { draw: "lock", bg: SAND }, back: { draw: "thanks", bg: SKY }, bye: { draw: "ghost", bg: SAND }, letter: { draw: "mail", bg: SKY }, talk: { draw: "chat", bg: SKY, from: .6 }, desk: { draw: "maker", bg: SKY, from: .3 },
  // Plus
  hug: { draw: "thanks", bg: SUN }, kettle: { draw: "kettle", bg: SUN, from: .5 }, days: { draw: "tear", bg: SUN }, chai: { draw: "chai", bg: SAND, from: .7 }, last: { draw: "night", bg: SUN }, boom: { draw: "boom", bg: SUN, from: .3 }, coin: { draw: "coin", bg: MINT }, card: { draw: "card", bg: PEACH, from: .42 },
  // papers and requests
  filed: { draw: "cabinet", bg: MINT, from: .5 }, juniors: { draw: "juniors", bg: MINT }, snap: { draw: "snap", bg: PEACH, from: .5 }, clean: { draw: "rub", bg: MINT, from: .6 }, twice: { draw: "bag", bg: MINT, from: .3 }, crown: { draw: "crown", bg: SUN, from: .5 },
  seek: { draw: "seek", bg: SKY }, chute: { draw: "chute", bg: MINT, from: .6 }, dog: { draw: "dog", bg: PEACH, from: .2 },
  // the weekly ones, each a colour of its own
  "w-party": { draw: "party", bg: "#FFC93C", paint: "#FFF3C4" }, "w-signal": { draw: "signal", bg: "#BFE0FA", from: .5 }, "w-robot": { draw: "robot", bg: "#C9EBD3", from: .55, size: 184 }, "w-ghost": { draw: "ghost", bg: "#F6C9B8", from: .2 }, "w-plane": { draw: "plane", bg: "#FFE07A", paint: "#FF9D5C", from: .5 },
  "w-dog": { draw: "dog", bg: "#F7D9A8", from: .2 }, "w-night": { draw: "night", bg: "#B9D3EE", from: .3 }, "w-target": { draw: "target", bg: "#FFB59E", from: .6 }, "w-magnet": { draw: "magnet", bg: "#CDEBC2", from: .4 },
});
export type ArtName = keyof typeof ART;
