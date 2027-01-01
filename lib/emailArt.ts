// Each email's drawing: which doodle, on what colour, and from which moment of its loop the GIF starts (`from`, 0 to 1:
// some inboxes show only the first frame). Made by scripts/email-gifs.ts into public/email/d/<name>.gif.
// `say`: what is in the drawing, in words: its alt text, and what the writer (lib/mailWriter) is told. Only the ones for the
// weekly emails have it.
type Art = { draw: string; bg: string; from?: number; paint?: string; size?: number; say?: string };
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
  "w-party": { draw: "party", bg: "#FFC93C", paint: "#FFF3C4" }, "w-signal": { draw: "signal", bg: "#BFE0FA", from: .5, say: "Someone chasing the internet signal with a butterfly net." }, "w-robot": { draw: "robot", bg: "#C9EBD3", from: .55, size: 184, say: "A robot lifting its box off: there's a student inside." }, "w-ghost": { draw: "ghost", bg: "#F6C9B8", from: .2, say: "The ghost of an exam page, floating." }, "w-plane": { draw: "plane", bg: "#FFE07A", paint: "#FF9D5C", from: .5, say: "A paper plane pulling at its string, ready to fly." },
  "w-dog": { draw: "dog", bg: "#F7D9A8", from: .2, say: "A very pleased dog, chewing a page." }, "w-night": { draw: "night", bg: "#B9D3EE", from: .3, say: "A student at a desk at midnight, books on both sides." }, "w-target": { draw: "target", bg: "#FFB59E", from: .6, say: "An arrow in the middle of a target." }, "w-magnet": { draw: "magnet", bg: "#CDEBC2", from: .4, say: "A magnet pulling question papers in." },
  // the same doodles as in the app, in the weekly emails' colours
  "w-bag": { draw: "bag", bg: "#F3E3C3", from: .3, say: "A hungry school bag snapping up question papers." }, "w-chai": { draw: "chai", bg: "#BDE7E4", from: .7, say: "A glass of cutting chai with a sleepy smile, a biscuit dipping in." }, "w-pencil": { draw: "pencil", bg: "#FFD5DC", from: .2, say: "A pencil writing fast, until its tip snaps." }, "w-kettle": { draw: "kettle", bg: "#CDEBC2", from: .5, say: "A smiling kettle pouring chai into three glasses." },
  "w-juniors": { draw: "juniors", bg: "#BFE0FA", say: "Two juniors sharing one question paper." }, "w-chute": { draw: "chute", bg: "#F7D9A8", from: .6, say: "A question paper landing by parachute, someone cheering below." }, "w-mail": { draw: "mail", bg: "#FFB59E", say: "A letter with wings, in a hurry." }, "w-boom": { draw: "boom", bg: "#C9EBD3", from: .3, say: "A boomerang coming back to someone's hand." }, "w-snap": { draw: "snap", bg: "#FFE07A", paint: "#FF9D5C", from: .5, say: "A question paper posing for a camera." },
  "w-door": { draw: "door", bg: "#FFD5DC", from: .4, say: "Someone waving from an open door." }, "w-uni": { draw: "uni", bg: "#B9D3EE", say: "A pile of books wearing a graduation cap." }, "w-maker": { draw: "maker", bg: "#F6C9B8", from: .3, say: "A student at a laptop with headphones, papers flying past." }, "w-seek": { draw: "seek", bg: "#FFE07A", paint: "#FF9D5C", say: "A magnifying glass on legs, looking everywhere." }, "w-crown": { draw: "crown", bg: "#BDE7E4", from: .5, say: "A crown landing on the winner's podium." }, "w-rub": { draw: "rub", bg: "#F3E3C3", from: .6, say: "An eraser wiping pen marks off a question paper." },
  // situations and seasons (lib/situations)
  "s-kite": { draw: "s-kite", bg: "#BFE0FA", say: "A boy flying a kite whose tail is made of question papers." },
  "s-holi": { draw: "s-holi", bg: "#FFD5DC", from: 0.5, say: "Someone spraying colour from a pichkari, splashes everywhere." },
  "s-diya": { draw: "s-diya", bg: "#F6B98F", say: "A lit diya with a delighted face." },
  "s-rakhi": { draw: "s-rakhi", bg: "#CDEBC2", say: "A wrist wearing a smiling rakhi." },
  "s-modak": { draw: "s-modak", bg: "#FFE07A", paint: "#FF9D5C", say: "Three modaks on a plate, the middle one jumping for attention." },
  "s-ravan": { draw: "s-ravan", bg: "#FFB59E", say: "Ravan with ten heads, each with its own excuse." },
  "s-moon": { draw: "s-moon", bg: "#B9D3EE", from: 0.3, say: "A sleepy crescent moon and a swinging lantern." },
  "s-march": { draw: "s-march", bg: "#C9EBD3", from: 0.2, say: "Three question papers marching in a parade." },
  "s-santa": { draw: "s-santa", bg: "#BDE7E4", from: .45, say: "A question paper in a Santa cap, dragging a sack of papers." },
  "s-board": { draw: "s-board", bg: "#F3E3C3", from: 0.4, say: "A classroom blackboard with a strict teacher drawn on it." },
  "s-books": { draw: "s-books", bg: "#FFE9A3", paint: "#FF9D5C", from: 0.4, say: "A pile of books asleep under a string of flowers." },
  "s-admit": { draw: "s-admit", bg: "#FFB59E", say: "A nervous admit card, sweating." },
  "s-clock": { draw: "s-clock", bg: "#BFE0FA", from: 0.3, say: "An exam hall clock on legs, grinning, its hand spinning." },
  "s-pens": { draw: "s-pens", bg: "#F7D9A8", from: 0.4, say: "Two cheerful pens, and a third one that looks worried." },
  "s-cooker": { draw: "s-cooker", bg: "#FFD5DC", from: 0.4, say: "A pressure cooker with a worried face, about to whistle." },
  "s-rain": { draw: "s-rain", bg: "#B9D3EE", from: .45, say: "A question paper walking in the rain under an umbrella." },
  "s-lolly": { draw: "s-lolly", bg: "#FFB59E", from: 0.3, say: "An ice lolly melting in the sun." },
  "s-razai": { draw: "s-razai", bg: "#BDE7E4", from: 0.4, say: "A student buried in a razai, one hand out, holding up a question paper." },
  "s-cricket": { draw: "s-cricket", bg: "#CDEBC2", from: 0.3, say: "A question paper at the crease with a bat, guarding the stumps." },
  "s-train": { draw: "s-train", bg: "#F6C9B8", from: 0.4, say: "A happy little train, puffing along." },
  "s-phone": { draw: "s-phone", bg: "#C9EBD3", from: 0.4, say: "A phone with huge eyes, waving at you to come back." },
  "s-alarm": { draw: "s-alarm", bg: "#FFE07A", paint: "#FF9D5C", from: 0.4, say: "An alarm clock jumping and yelling." },
  "s-samosa": { draw: "s-samosa", bg: "#BFE0FA", from: 0.4, say: "A smiling samosa, steaming, beside a bowl of chutney." },
  "s-auto": { draw: "s-auto", bg: "#FFD5DC", from: 0.4, say: "An auto rickshaw racing with question papers on its roof." },
  "s-mountain": { draw: "s-mountain", bg: "#BFE0FA", from: 0.4, say: "A tiny climber with a backpack near the top of a mountain." },
  "s-result": { draw: "s-result", bg: "#F3E3C3", say: "Someone hiding behind their hands, peeking through the fingers." },
  "s-cap": { draw: "s-cap", bg: "#BDE7E4", from: 0.5, say: "A student throwing a graduation cap in the air." },
  "s-beach": { draw: "s-beach", bg: "#F7D9A8", from: 0.2, say: "A question paper sunbathing on a beach chair in sunglasses." },
  "s-candle": { draw: "s-candle", bg: "#B9D3EE", from: 0.4, say: "A smiling candle during a power cut, a question paper beside it." },
  "s-brain": { draw: "s-brain", bg: "#FFD5DC", from: 0.4, say: "A brain lifting weights." },
  "s-cat": { draw: "s-cat", bg: "#CDEBC2", from: 0.4, say: "A cat asleep on someone's open notes." },
});
export type ArtName = keyof typeof ART;
