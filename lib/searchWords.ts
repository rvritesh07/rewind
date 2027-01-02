// The language of the paper search: how students type (Hindi, Hinglish, short forms, nicknames of boards) and the words
// papers are stored under. lib/paperSearch does the matching; add a word here when Admin → Searches shows a new one.
const PHRASES: Array<[RegExp, string]> = [
  [/जीव\s*विज्ञान/g, "biology"], [/राजनीति(?:क)?\s*विज्ञान|राजनीति\s*शास्त्र/g, "political science"], [/सामाजिक\s*विज्ञान/g, "social science"],
  [/गृह\s*विज्ञान/g, "home science"], [/व्यवसाय\s*अध्ययन/g, "business studies"], [/कंप्यूटर\s*विज्ञान/g, "computer science"],
  [/\blife\s*sciences?\b/gi, "lifescience"], [/प्रश्न\s*पत्र/g, " "], [/प्रीवियस\s*(?:ईयर|इयर)/g, " "], [/question\s*papers?/gi, " "], [/previous\s*years?/gi, " "], [/\b(?:sample|model)\s*papers?\b/gi, " "],
];
const WORDS: Record<string, string> = {
  "गणित": "math", "विज्ञान": "science", "भौतिकी": "physics", "भौतिक": "physics", "रसायन": "chemistry", "रसायनशास्त्र": "chemistry",
  "अंग्रेजी": "english", "अंग्रेज़ी": "english", "हिंदी": "hindi", "हिन्दी": "hindi", "संस्कृत": "sanskrit", "उर्दू": "urdu",
  "इतिहास": "history", "भूगोल": "geography", "अर्थशास्त्र": "economics", "समाजशास्त्र": "sociology", "मनोविज्ञान": "psychology",
  "दर्शनशास्त्र": "philosophy", "लेखाशास्त्र": "accountancy", "लेखांकन": "accountancy", "कंप्यूटर": "computer", "जीवविज्ञान": "biology",
  "झारखंड": "jharkhand", "बिहार": "bihar", "बोर्ड": "board", "यूनिवर्सिटी": "university", "विश्वविद्यालय": "university", "सेमेस्टर": "semester", "यूपी": "up", "सीबीएसई": "cbse", "जैक": "jac", "बीसीए": "bca", "बीए": "ba", "बीएससी": "bsc", "बीकॉम": "bcom", "बीएड": "bed", "डीएलएड": "d.el.ed", "नीट": "neet",
  "कक्षा": "", "क्लास": "", "दसवीं": "10", "मैट्रिक": "10", "बारहवीं": "12", "इंटर": "12", "पेपर": "", "वर्ष": "",
  "maths": "math", "mathematic": "math", "ganit": "math", "vigyan": "science", "itihas": "history", "bhugol": "geography", "sst": "social science",
  "eng": "english", "angrezi": "english", "phy": "physics", "chem": "chemistry", "kemistry": "chemistry", "bio": "biology", "pcm": "physics|chemistry|math", "pcb": "physics|chemistry|biology", "zoo": "zoology", "geo": "geography", "his": "history",
  "eco": "economics", "accounts": "accountancy", "acc": "accountancy", "bst": "business studies", "pol": "political", "polity": "political", "sci": "science", "psy": "psychology", "physcology": "psychology", "pshycology": "psychology", "psycology": "psychology", "socio": "sociology", "philo": "philosophy", "cs": "computer science", "cse": "cse|computer", "ece": "ece|electronics", "os": "operating system", "dsa": "data structure", "coa": "computer organization", "ai": "ai|artificial", "lifescience": "life|botany|zoology|biology",
  "prelims": "preliminary", "mains": "main", "pre": "pre|preliminary", "csat": "preliminary", "adv": "advanced", "ias": "upsc civil", "nda": "defence academy", "cds": "combined defence", "ese": "engineering services", "ifos": "indian forest",
  "10th": "10", "12th": "12", "x": "10", "xi": "11", "xii": "12", "matric": "10", "metric": "10", "inter": "12", "intermediate": "12",
  "bseb": "bihar", "deled": "d.el.ed", "dled": "d.el.ed", "dbms": "database management", "daa": "daa|design analysis algorithm", "oops": "object oriented", "evs": "environmental|environment", "farsi": "persian|farsi",
  "borth": "board", "bord": "board", "boad": "board", "bourd": "board", "tire": "tre", "tyre": "tre", "tier": "tre", "fenal": "", "finel": "", "mejor": "major", "bhasa": "bhasha", "smku": "skmu",
  "pyq": "", "pyqs": "", "pyp": "", "paper": "", "papers": "", "class": "", "std": "", "of": "", "the": "", "for": "", "and": "",
};

// words that say nothing about which paper: Hinglish and English small talk
const FILLER = new Set(("a an the of for and or in on at to by from with as is are was be am do does did can could should will would i you we me my your our it this that these those there here what whats which who how why when where so "
  + "ka ke ki ko se mein mai me h hai hain ho tha kya kyu kaise aur ya bhi toh wala wale wali vala vale chahiye chaiye chahie chahiya mujhe muje mera mere mujhko hame humko dedo dena dijiye dijie milega mil jayega bhai bro yaar sir mam madam sab sabhi sare sara saare saara pura liye liya "
  + "ye yeh vo woh sakta sakte sakti likhiye likho batao bolo karo karna raha please plz pls need want give get find search show send looking download pdf free online link app website book notes all any every previous prev privious last past old new latest recent years year yr yrs "
  + "pyq pyqs pyp question questions ques que qustion answer answers ans solution solutions solved paper papers peper pepper ppr exam exams examination final test sheet set wise medium student students session batch important imp guess class cls std standard sem semester subject optional numerical numericals pq "
  + "hello hi hey heyy yo hii ok okay thanks thank chat going doing का के की को से में है हैं और या भी चाहिए मुझे पेपर प्रश्न उत्तर साल कक्षा क्लास का").split(/\s+/));
export const isFiller = (w: string) => FILLER.has(w);

/** Nicknames, cities and states students use for a board or university, by a piece of its full name. Short names and
 *  initials (BTU, RTU, SKMU) are worked out in lib/paperSearch and don't need a line here. */
const NICK: [RegExp, string][] = [
  [/^Jharkhand Academic/, "ranchi"], [/^University of Delhi/, "du sol ncweb"], [/^Birla Institute of Technology, R/, "mesra jharkhand"], [/^Sido Kanhu/, "sidhu kanho dumka jharkhand santhal"],
  [/^Kolhan/, "chaibasa jharkhand"], [/^Ranchi Univ/, "jharkhand"], [/^Nilamber/, "palamu medininagar daltonganj jharkhand"], [/^Uttar Pradesh Madhyamik/, "up"], [/^Bihar School/, "bseb patna"],
  [/^Council for the Indian School/, "icse isc cisce"], [/^Smt\. Nathibai/, "sndt"], [/^Rajasthan Technical/, "kota skit"], [/^Bhakta Kavi/, "junagadh gujarat"], [/^Veer Narmad/, "vnsgu"], [/^Uttarakhand Open/, "haldwani"],
  [/^Mahatma Gandhi University/, "mg kerala"], [/^Utkal/, "odisha"], [/^Alagappa/, "tamilnadu"], [/^Mangalore/, "karnataka"], [/^Union Public/, "upsc ifs ies"], [/^Bihar Public/, "bpsc tre"], [/^Rajasthan Public/, "rpsc ras"],
  [/^Joint Entrance Examination \(Main/, "jee mains nta iit"], [/^JEE Adv/, "jee iit"], [/^Joint Admission/, "jam iit"], [/^Graduate Apt/, "gate iit"], [/^IISER/, "iat iiser"], [/^National Entrance/, "niser nest"],
  [/^Central Board/, "cbse"], [/^Vellore/, "vit vitap"],
];
/** What a kind of board is called ("jharkhand board" is JAC, not JPSC). */
const KIND: Record<string, string> = { "school-boards": "board school", universities: "university college vishwavidyalaya", entrance: "entrance exam", "govt-jobs": "job bharti recruitment commission" };
const GENERIC = new Set("university institute board commission examination examinations engineering service services public national open common entrance test joint admission school council central education secondary technical technology main mains advanced masters design academic aptitude undergraduate graduate certificate union selection screening college women womens south indian".split(" "));

/** The names a board answers to: `own` words point at it alone, `loose` ones ("university") only help. */
export function boardNames(full: string, short: string, category: string): { own: string[]; loose: string[] } {
  const ws = (s: string) => s.toLowerCase().replace(/['’.]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !FILLER.has(w));
  const core = full.replace(/,.*| - .*|\(.*/, "");
  const initials = core.split(/[\s-]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("").toLowerCase();
  const nick = NICK.filter(([re]) => re.test(full)).flatMap(([, w]) => w.split(" "));
  const words = [...ws(full), ...ws(short)];
  return { own: [...new Set([...words.filter((w) => !GENERIC.has(w)), ...(initials.length > 2 ? [initials] : []), ...nick])], loose: [...new Set([...words.filter((w) => GENERIC.has(w)), ...(KIND[category] || "").split(" ")])].filter(Boolean) };
}

/** Boards and exams students ask for that may not be here: never "corrected" to one that is (CTET is not a typo). */
export const KNOWN_EXAMS = new Set("ctet tet stet uptet btet jtet htet reet nimcet nift nid afcat capf ssc cgl chsl mts rrb ntpc alp railway neet cuet clat xat mat cmat snap net ugcnet jrf csir mpsc uppsc mppsc ukpsc gpsc wbpsc opsc hpsc ppsc kpsc jssc bssc upsssc ibps sbi rbi lic mht cet mhtcet kcet comedk viteee bitsat srmjeee eamcet wbbse wbchse mpbse rbse hbse pseb gseb cgbse hpbose bse chse hsc nios aktu gtu vtu ptu mdu kuk bhu amu jnu jmi lpu anna mumbai pune osmania calcutta makaut msbte sppu csjm ccsu dbrau".split(" "));

/** Another name for the same thing, tried only when the word itself isn't there ("history" in Class 10 is in Social Science). */
export const INSTEAD: Record<string, string> = { history: "social", civics: "social", geography: "social", physics: "science", chemistry: "science", biology: "science", statistics: "math", commerce: "accountancy|business", arts: "history|political" };

export function searchWords(q: string): string {
  let s = ` ${q.normalize("NFC")} `;
  for (const [re, to] of PHRASES) s = s.replace(re, ` ${to} `);
  s = s.replace(/(\d+)\s*(?:वीं|वी|th)(?=\s)/g, "$1");
  const out = s.split(/\s+/).filter(Boolean).map((w) => { const k = w.toLowerCase(); return k in WORDS ? WORDS[k].split("|")[0] : w; }).filter(Boolean);
  return out.join(" ").trim();
}
export const wordFor = (w: string): string | undefined => WORDS[w];
export const phrases = (s: string) => PHRASES.reduce((a, [re, to]) => a.replace(re, ` ${to} `), s);
