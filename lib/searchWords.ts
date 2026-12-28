// Turn what students type into words the paper index knows. Hindi subject words and everyday short forms
// ("गणित 10वीं", "sst 2024", "maths") become the English names the papers are stored under; filler words
// ("question paper", "प्रश्न पत्र", "pyq") are dropped so they don't filter everything out.
const PHRASES: Array<[RegExp, string]> = [
  [/जीव\s*विज्ञान/g, "biology"], [/राजनीति(?:क)?\s*विज्ञान/g, "political science"], [/सामाजिक\s*विज्ञान/g, "social science"],
  [/गृह\s*विज्ञान/g, "home science"], [/व्यवसाय\s*अध्ययन/g, "business studies"], [/कंप्यूटर\s*विज्ञान/g, "computer science"],
  [/प्रश्न\s*पत्र/g, " "], [/question\s*papers?/gi, " "], [/previous\s*years?/gi, " "], [/\bsample\s*papers?\b/gi, " "],
];
const WORDS: Record<string, string> = {
  "गणित": "math", "विज्ञान": "science", "भौतिकी": "physics", "भौतिक": "physics", "रसायन": "chemistry", "रसायनशास्त्र": "chemistry",
  "अंग्रेजी": "english", "अंग्रेज़ी": "english", "हिंदी": "hindi", "हिन्दी": "hindi", "संस्कृत": "sanskrit", "उर्दू": "urdu",
  "इतिहास": "history", "भूगोल": "geography", "अर्थशास्त्र": "economics", "समाजशास्त्र": "sociology", "मनोविज्ञान": "psychology",
  "दर्शनशास्त्र": "philosophy", "लेखाशास्त्र": "accountancy", "लेखांकन": "accountancy", "कंप्यूटर": "computer", "जीवविज्ञान": "biology",
  "कक्षा": "", "क्लास": "", "दसवीं": "10", "मैट्रिक": "10", "बारहवीं": "12", "इंटर": "12", "पेपर": "", "वर्ष": "",
  "maths": "math", "mathematic": "math", "sst": "social science", "eng": "english", "phy": "physics", "chem": "chemistry", "bio": "biology",
  "eco": "economics", "accounts": "accountancy", "acc": "accountancy", "bst": "business studies", "pol": "political", "cs": "computer science",
  "10th": "10", "12th": "12", "x": "10", "xii": "12", "matric": "10", "inter": "12", "intermediate": "12",
  "du": "delhi", "bseb": "bihar", "deled": "d.el.ed", "dled": "d.el.ed", "dbms": "database management", "daa": "design analysis algorithm", "oops": "object oriented", "evs": "environmental",
  "pyq": "", "pyqs": "", "paper": "", "papers": "", "class": "", "std": "", "of": "", "the": "", "for": "", "and": "",
};
export function searchWords(q: string): string {
  let s = ` ${q.normalize("NFC")} `;
  for (const [re, to] of PHRASES) s = s.replace(re, ` ${to} `);
  s = s.replace(/(\d+)\s*(?:वीं|वी|th)(?=\s)/g, "$1");
  const out = s.split(/\s+/).filter(Boolean).map((w) => { const k = w.toLowerCase(); return k in WORDS ? WORDS[k] : w; }).filter(Boolean);
  return out.join(" ").trim();
}
