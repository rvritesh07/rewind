// Crawler sources set up from code: official question-paper pages of universities and exam bodies that are in Rewind's
// catalogue. Running this file adds the courses each source needs and saves the source (matched by its address), then
// marks it "Try" so the dry-run job (scripts/try-sources.ts) reads it next. Nothing is published by this file.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/sources.ts
// Rules for adding a site: official pages (the university / board itself) are filed as they are; another website's copies
// of real board papers are retyped (mode "rebuild": questions only, their file is never stored). robots.txt is respected
// (the crawler checks it on every page), and only real exam papers (syllabus, answer keys, notices are excluded).
import { coreClient } from "../lib/coreDb";
import { EXCLUDE } from "../lib/crawler/findSource";
import { RTU_BTECH } from "./rtuBtech";
import { BIHAR_CLASSES, BIHAR_LANGS, BIHAR_SUBJECTS } from "./biharBoard";
import { JEE_LANGS, JEE_MAIN } from "./jeeMain";
import { courseKey, isCourse } from "../lib/courses";

type Prog = { name: string; level?: string; match: string };
export type Def = {
  body: string;                 // the university / exam body, by its exact name in the catalogue
  name: string; url: string;
  link_pattern: string; follow_pattern?: string; exclude_pattern?: string; include_pattern?: string; max_pages?: number;
  programs?: Prog[];            // created when missing; "match" (tested on address + text) files a paper under it
  default_program?: string;     // name of one of programs
  variant_rules?: { match: string; variant?: string; year?: number | string; language?: string }[];
  subject_rules?: { match: string; subject: string; on?: "url"; program?: string }[];
  default_variant?: string; default_language?: string; min_year?: number;
  row_selector?: string; label_selector?: string; heading_selector?: string;
  auto_publish?: boolean; enabled?: boolean; mode?: "file" | "rebuild";
  permission?: string;          // another website's owner said yes in writing: who, where, when (skips its robots.txt)
  rewrite_from?: string; rewrite_to?: string; // a page per paper (x.html) whose PDF has a predictable address (x.pdf)
  adapter?: string; adapter_cfg?: Record<string, unknown>; // a site reader (lib/crawler/adapters.ts) and its settings
  exam_from_heading?: boolean;  // file each paper under the exam named in its heading (made when new) — commissions
  aliases?: string[];           // other names the body may already have in the catalogue (SQL "ilike" patterns)
  create?: { category_id: string; short_name: string; name_hi?: string; state?: string; website?: string }; // add the body when missing
};


// VIT (Vellore Institute of Technology): VIT doesn't publish its papers; students keep them in public GitHub repositories.
// CAT 1 / CAT 2 (mid-semester) and FAT (final) papers, filed under the course folder's name. The year comes from the file
// name ("WIN 2020", "FALL19", "2K19"); a paper without one waits in the Inbox. Tutorials, solutions and notes are skipped.
const VIT_EXCLUDE = EXCLUDE.slice(0, -1) + "|tutorial|assignment|solution|answer|\\bnotes?\\b|lab[ _-]?(manual|record)|digital[ _-]?assignment|\\bDA\\b|\\.md$)";
const VIT_SESSIONS = [
  { match: "(?<!\\d)(20[12]\\d)(?!\\d)", year: "$1" }, { match: "\\b2K(\\d\\d)\\b", year: "20$1" },
  { match: "\\b(FALL|WIN(?:TER)?|SUMMER)[ _-]?'?(\\d\\d)(?!\\d)", year: "20$2" },
  { match: "\\bCAT[ _-]?(1|I)\\b", variant: "CAT 1" }, { match: "\\bCAT[ _-]?(2|II)\\b", variant: "CAT 2" },
  { match: "\\bFAT\\b", variant: "FAT" }, { match: "\\bquiz", variant: "Quiz" },
];
const VIT = { body: "Vellore Institute of Technology", aliases: ["Vellore Institute of Technology%", "VIT University%", "VIT, Vellore%"],
  create: { category_id: "universities", short_name: "VIT", state: "Tamil Nadu", website: "https://vit.ac.in" } };

// UP Board (upboardonline.com): the site's names → the board's subjects. First match wins.
const UP_SUBJECTS: Record<"10" | "12", [string, string][]> = {
  "10": [["(prarambhik|elementary)-hindi|hindi-prarambhik", "Elementary Hindi"], ["hindi", "Hindi"], ["english", "English"], ["mathematics", "Mathematics"], ["social-science", "Social Science"], ["home-science", "Home Science"], ["science", "Science"],
    ["sanskrit", "Sanskrit"], ["urdu", "Urdu"], ["arbi", "Arabic"], ["pali", "Pali"], ["chitrakala|drawing", "Drawing (Chitrakala)"], ["computer", "Computer"], ["vanijya", "Commerce (Vanijya)"], ["agriculture|krishi", "Agriculture"]],
  "12": [["hindi-general", "General Hindi"], ["hindi", "Hindi"], ["english", "English"], ["maths?|mathematics", "Mathematics"], ["physics", "Physics"], ["chemistry", "Chemistry"], ["biology", "Biology"],
    ["accountancy-330", "Logic (Tarkshastra)"], ["accountancy|bookkeeping-and-accountancy|bahikhata-avam-lekhashastra", "Accountancy"], ["business-studies|business-organization-and-correspondence|vyap[a-z]+-sang[a-z]+-avam-pa?tra-vya[a-z]+", "Business Studies"], ["adhikoshan-tatva", "Elements of Banking"],
    ["agriculture-shasy-vigyan-p6", "Agriculture: Agronomy (Paper VI)"], ["agriculture-economics-p7", "Agriculture: Economics (Paper VII)"], ["agriculture-jantu-vigyan-p8", "Agriculture: Zoology (Paper VIII)"], ["agriculture-pashu-palan.*-p9", "Agriculture: Animal Husbandry (Paper IX)"], ["agriculture-rashayan-vigyan-p10", "Agriculture: Chemistry (Paper X)"],
    ["civics|naa?grik-shastra", "Civics (Nagrik Shastra)"], ["history|itihas", "History"], ["geography", "Geography"], ["economics", "Economics"], ["sociology", "Sociology"], ["psychology", "Psychology"], ["shiksha-?shastra", "Education (Shiksha Shastra)"],
    ["home-science", "Home Science"], ["computer", "Computer"], ["chitrakala-alekhan", "Drawing Design (Alekhan)"], ["chitrakala", "Drawing (Chitrakala)"], ["sanskrit", "Sanskrit"], ["urdu", "Urdu"]],
};
// "PHYSICS-1-372-IK-2015" → Paper I · Set 372 IK (read from the link's text, which is in capitals). Until 2018 Class 12 subjects
// had two papers, told apart by their code even when the name leaves the number out.
const UP_P1 = "(?:30[14]|309|322|328|330|332|334|341|343|355|362|364|37[246]|384|614)", UP_P2 = "(?:30[258]|310|323|329|333|335|342|344|357|363|365|37[357]|385|615)";
// not a board original, or a second copy of one under another name (seen on their covers)
const UP_NOT = "|class-12-(arts-8002|maths-8014|social-science-825|english-a-322|physics-p1|civics-323-c[vw]-2026|bahikhata|vyaparik-sanghtan)|822-av-v2|801-hc-2019|824-it-2019|824-bl-2018|335-gh-2014";
const UP_SETS = [
  { match: "home-science-302-gc-2019", variant: "Main exam · Set 328 GC" }, { match: "373-fa-2018", variant: "Main exam · Paper II · Set 373 FR" }, { match: "363-dx-2016", variant: "Main exam · Paper II · Set 363 XD" }, { match: "373-ik-2012", variant: "Main exam · Paper II · Set 373 II" }, { match: "-(\\d{3})-4-20\\d\\d(?!\\.pdf)", variant: "Main exam · Set $1 IV" }, // the site's slips: the cover says otherwise
  { match: "class-10-english-b-614-([a-z]{2})-2018(?!\\.pdf)", variant: "Main exam · English B, Paper I · Set 614 $1" }, { match: "class-10-english-b-615-([a-z]{2})-2018(?!\\.pdf)", variant: "Main exam · English B, Paper II · Set 615 $1" },
  { match: `class-12-.*-(${UP_P1})(?:-\\d)?-([a-z]{2,3})-201[0-8](?!\\.pdf)`, variant: "Main exam · Paper I · Set $1 $2" }, { match: `class-12-.*-${UP_P1}-201[0-8](?!\\.pdf)`, variant: "Main exam · Paper I" },
  { match: `class-12-.*-(${UP_P2})(?:-\\d)?-([a-z]{2,3})-201[0-8](?!\\.pdf)`, variant: "Main exam · Paper II · Set $1 $2" }, { match: `class-12-.*-${UP_P2}-201[0-8](?!\\.pdf)`, variant: "Main exam · Paper II" },
  { match: "-(\\d{3})-([a-z]{2,3})-20\\d\\d(?!\\.pdf)", variant: "Main exam · Set $1 $2" },
  { match: "class-1[02]-english-", language: "English" }, { match: "class-1[02]-urdu-", language: "Urdu" }, { match: "class-1[02]-sanskrit-", language: "Sanskrit" }, { match: "-(hindi|hindi-general|prarambhik-hindi|hindi-prarambhik)-", language: "Hindi" },
];

export const SOURCES: Def[] = [
  {
    ...VIT,
    name: "VIT B.Tech CAT/FAT papers — students' collection (github.com/puneet-chandna/VIT-PYQPs-Paaji, CC0)",
    url: "https://github.com/puneet-chandna/VIT-PYQPs-Paaji",
    adapter: "github", adapter_cfg: { repo: "puneet-chandna/VIT-PYQPs-Paaji", branch: "main", root: "all papers/" },
    link_pattern: "\\.pdf$", exclude_pattern: VIT_EXCLUDE, min_year: 2018,
    programs: [{ name: "B.Tech", level: "ug", match: "." }], default_program: "B.Tech",
    variant_rules: VIT_SESSIONS, default_variant: "Exam",
    // "DBMS ( Database management systems)" → "Database management systems"; "( .Net Programming)" → ".Net Programming"
    subject_rules: [{ match: "^\\s*(?:[A-Z.]{2,6}(?:\\s+or\\s+[A-Z.]{2,6})?)?\\s*\\(\\s*(.{4,}?)\\s*\\)\\s*$", subject: "$1" }],
    auto_publish: true, enabled: true, // CC0 (public domain): the files are filed as they are
  },
  {
    ...VIT,
    name: "VIT MCA CAT/FAT papers — students' collection (github.com/CodeVinayak/VIT-MCA-Papers)",
    url: "https://github.com/CodeVinayak/VIT-MCA-Papers",
    adapter: "github", adapter_cfg: { repo: "CodeVinayak/VIT-MCA-Papers", branch: "main", root: "" },
    link_pattern: "\\.pdf$", exclude_pattern: VIT_EXCLUDE + "|research paper", min_year: 2018,
    programs: [{ name: "MCA", level: "pg", match: "." }], default_program: "MCA",
    variant_rules: VIT_SESSIONS, default_variant: "Exam",
    subject_rules: [{ match: "^\\[([A-Z0-9]+)\\]\\s*(.+)$", subject: "$2" }],
    mode: "rebuild", auto_publish: true, enabled: true, // no licence on the repository: questions retyped, the file isn't stored
  },
  {
    body: "Indira Gandhi National Open University",
    name: "IGNOU term-end papers (webservices.ignou.ac.in) — all schools",
    url: "https://webservices.ignou.ac.in/Pre-Question/",
    // session pages since December 2021, and the school pages inside them
    follow_pattern: "webservices\\.ignou\\.ac\\.in/Pre-Question/Question%20Papers?%20(June|Jun|December|Dec)%20(202[1-9])/[^?]*\\.htm$",
    link_pattern: "/Pre-Question/Question%20Papers?%20[^/]+/.+\\.pdf$",
    exclude_pattern: EXCLUDE, max_pages: 320, min_year: 2021,
    // folder → programme ("SOCIS/BCA/BCS-11.pdf"); a folder not listed here waits in the Inbox
    programs: [
      { name: "BCA", level: "ug", match: "/BCA/" },
      { name: "MCA", level: "pg", match: "/MCA(_NEW|2005-2020)/" },
      { name: "BA / B.Com / B.Sc (CBCS)", level: "ug", match: "/BAG-BCOMG-BSCG/" },
      { name: "B.Com", level: "ug", match: "/B\\.COM/" },
      { name: "MBA", level: "pg", match: "/MBA-MBF/" },
      ...([["BDP", "BA / B.Com / B.Sc (BDP)", "ug"], ["B\\.ED( REVISED)?", "B.Ed", "pg"], ["MA\\(EDU\\)MED", "MA Education / M.Ed", "pg"],
        ["PH\\.D-MPHIL|PHD", "Ph.D / M.Phil coursework", "pg"], ["MAPY", "MA Psychology", "pg"], ["MSCENV", "M.Sc Environmental Science", "pg"],
        ["BSW", "BSW", "ug"], ["MSW( COUNSELLING)?", "MSW", "pg"], ["MSC MATHEMATICS", "M.Sc Mathematics", "pg"],
        ["PGJMC-MAJMC", "MA Journalism & Mass Communication", "pg"], ["MAGDS", "MA Gender & Development Studies", "pg"], ["MTM", "Master of Tourism Management", "pg"],
        ["BTMC", "Bachelor of Tourism Management", "ug"], ["BSC NURSING", "B.Sc Nursing (Post Basic)", "ug"], ["MATS", "MA Translation Studies", "pg"],
        ["MADVS", "MA Development Studies", "pg"], ["MARD", "MA Rural Development", "pg"], ["MADE", "MA Distance Education", "pg"],
        ["PGDCA_NEW", "PG Diploma in Computer Applications", "pg"], ["MSCDFSM", "M.Sc Dietetics & Food Service Management", "pg"],
        ["MEG", "MA English", "pg"], ["MHD", "MA Hindi", "pg"], ["MAH", "MA History", "pg"], ["MPS", "MA Political Science", "pg"],
        ["MEC", "MA Economics", "pg"], ["MSO", "MA Sociology", "pg"], ["MPA", "MA Public Administration", "pg"], ["MAAN", "MA Anthropology", "pg"],
        ["D\\.EL\\.ED", "D.El.Ed", "ug"], ["PGDWGS", "PG Diploma in Women's & Gender Studies", "pg"], ["PGDAST", "PG Diploma in Applied Statistics", "pg"],
        ["PGDEOH", "PG Diploma in Environmental & Occupational Health", "pg"], ["MSCCFT", "M.Sc Counselling & Family Therapy", "pg"],
        ["PGDESD", "PG Diploma in Environment & Sustainable Development", "pg"], ["PGDIPR", "PG Diploma in Intellectual Property Rights", "pg"],
        ["PGCAE-PGDAE-MAAE", "MA Adult Education", "pg"], ["DNA", "Diploma in Nursing Administration", "ug"], ["DIWM", "Diploma in Watershed Management", "ug"],
        ["PGDIS", "PG Diploma in Information Security", "pg"], ["PGDDC", "PG Diploma in Development Communication", "pg"], ["DDT", "Diploma in Dairy Technology", "ug"],
        ["CTS-DTS-BTS", "Tourism Studies (CTS / DTS / BTS)", "ug"], ["CHCWM", "Certificate in Health Care Waste Management", "ug"],
      ] as const).map(([f, name, level]) => ({ name, level, match: `/(${f})/` })),
    ],
    variant_rules: [{ match: "(June|Jun)(%20| )20\\d\\d", variant: "June TEE" }, { match: "(December|Dec)(%20| )20\\d\\d", variant: "December TEE" }],
    // "3. BCS-11 Computer Basics and PC Software Jun 23" → "BCS-11 Computer Basics and PC Software"
    subject_rules: [
      { match: "^\\s*(?:\\d+\\s*\\.?\\s*)?([A-Z]{2,6}\\s?-?\\s?\\d{1,3}[A-Z]?)\\W+(Jun|June|Dec|December)\\w*\\W*\\d{2,4}\\s*$", subject: "$1" },
      { match: "^\\s*(?:\\d+\\s*\\.?\\s*)?([A-Z]{2,6}\\s?-?\\s?\\d{1,3}[A-Z]?)\\W+(.+?)\\s+(Jun|June|Dec|December)\\w*\\W*\\d{2,4}\\s*$", subject: "$1 $2" },
      { match: "^\\s*(?:\\d+\\s*\\.?\\s*)?([A-Z]{2,6}\\s?-?\\s?\\d{1,3}[A-Z]?)\\W+(.+?)\\s*$", subject: "$1 $2" }],
    row_selector: "tr", label_selector: "&",
    auto_publish: true, enabled: true,
  },
  {
    body: "Vardhman Mahaveer Open University, Kota",
    name: "VMOU Kota question bank (online.vmou.ac.in)",
    url: "https://online.vmou.ac.in/QB.aspx",
    link_pattern: "/QuestionBank/[^/]+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1,
    programs: [
      { name: "BA", level: "ug", match: "\\bBA-(I|II|III)\\b" }, { name: "B.Com", level: "ug", match: "\\bB\\.?COM\\b" },
      { name: "B.Sc", level: "ug", match: "\\bB\\.?SC\\b" }, { name: "MA", level: "pg", match: "\\bMA\\b" },
    ],
    default_variant: "Question bank",
    row_selector: "tr", label_selector: "td:nth-of-type(3)", heading_selector: "td:nth-of-type(2)",
    auto_publish: false, // no year on the page: these wait in the Inbox
    enabled: false,      // the site doesn't answer outside India (tried from the job's servers): needs the admin's browser relay
  },
  {
    body: "Smt. Nathibai Damodar Thackersey Women's University, Mumbai",
    name: "SNDT old question papers (sndt.ac.in)",
    url: "https://sndt.ac.in/node/674",
    link_pattern: "/old-question-papers/.+\\.(pdf|zip)$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2018,
    programs: [
      { name: "BA", level: "ug", match: "\\b(b\\.?a|ba)\\b[- ]+(i|ii|iii|1|2|3)\\b|\\bba-" }, { name: "B.Com", level: "ug", match: "\\bb\\.?com\\b" },
      { name: "MA", level: "pg", match: "\\bm\\.?a\\b|\\bma-" }, { name: "M.Com", level: "pg", match: "\\bm\\.?com\\b" },
      { name: "PG Diploma", level: "pg", match: "pg[- ]?diploma" }, { name: "Certificate course", level: "ug", match: "certificate" },
    ],
    auto_publish: false, enabled: true, // names vary: they wait in the Inbox for a quick check
  },
  {
    body: "University of Kerala, Thiruvananthapuram",
    name: "University of Kerala previous question papers (keralauniversity.ac.in)",
    url: "https://www.keralauniversity.ac.in/previous-qp",
    link_pattern: "/downloads/[^/]+\\.pdf$", exclude_pattern: EXCLUDE + "|model", max_pages: 1, min_year: 2018,
    programs: [
      { name: "B.Ed", level: "pg", match: "\\bB\\.?Ed\\b" }, { name: "B.Tech", level: "ug", match: "\\bB\\.?Tech\\b" },
      { name: "M.Sc", level: "pg", match: "\\bM\\.?\\s?Sc\\b" }, { name: "MA", level: "pg", match: "\\bM\\.A\\b|\\bMA\\b" },
      { name: "Ph.D entrance", level: "pg", match: "Ph\\.?D" },
    ],
    auto_publish: false, enabled: false, // links are "Click here" under plain paragraphs: needs its own reader first
  },
  {
    body: "Uttarakhand Open University",
    name: "UOU old question papers (uou.ac.in) — BA, B.Sc, B.Com, BBA, BCA, MA, M.Sc, M.Com, MBA, MCA",
    url: "https://uou.ac.in/old-question-papers",
    follow_pattern: "uou\\.ac\\.in/repository/oldqpapers/browse/(june|july|december|september)-202[2-9]/?$",
    link_pattern: "/repository/oldqpapers/download\\?file=",
    include_pattern: "file=[a-z]+-20\\d\\d/(BA|BSC|BCOM|BBA|BCA|MA|MSC|MCOM|MBA|MCA)[A-Z]*[-( ]?",
    exclude_pattern: EXCLUDE, max_pages: 10, min_year: 2022,
    programs: [
      { name: "MBA", level: "pg", match: "file=[^/]+/MBA" }, { name: "MCA", level: "pg", match: "file=[^/]+/MCA" },
      { name: "M.Com", level: "pg", match: "file=[^/]+/MCOM" }, { name: "M.Sc", level: "pg", match: "file=[^/]+/MSC" },
      { name: "MA", level: "pg", match: "file=[^/]+/MA" }, { name: "BBA", level: "ug", match: "file=[^/]+/BBA" },
      { name: "BCA", level: "ug", match: "file=[^/]+/BCA" }, { name: "B.Com", level: "ug", match: "file=[^/]+/BCOM" },
      { name: "B.Sc", level: "ug", match: "file=[^/]+/BSC" }, { name: "BA", level: "ug", match: "file=[^/]+/BA" },
    ],
    variant_rules: [{ match: "file=(june|july)-(20\\d\\d)", variant: "June exam", year: "$2" }, { match: "file=(december|september)-(20\\d\\d)", variant: "December exam", year: "$2" }],
    row_selector: "tr", label_selector: ".fr-file-name a",
    auto_publish: true, enabled: true,
  },
  {
    body: "Central Board of Secondary Education",
    name: "CBSE compartment / second board papers (cbse.gov.in) — main exams are already in",
    url: "https://www.cbse.gov.in/cbsenew/question-paper.html",
    link_pattern: "/question-paper/20\\d\\d-COMPTT/(XII|X|Second_Board_X)/[^/]+\\.zip$",
    exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2022,
    programs: [{ name: "Class 12", level: "school", match: "/XII/" }, { name: "Class 10", level: "school", match: "/(X|Second_Board_X)/" }],
    variant_rules: [{ match: "Second_Board_X", variant: "Second board exam" }, { match: "-COMPTT/", variant: "Compartment" }],
    auto_publish: true, enabled: false,
  },
  {
    body: "Birla Institute of Technology, Ranchi",
    name: "BIT Mesra question paper archive (bitmesra.ac.in) — all departments, mid and end semester",
    url: "https://bitmesra.ac.in/Other-Department-Pages/content/1/258/361",
    follow_pattern: "bitmesra\\.ac\\.in/Other-Department-Pages/content/1/258/(37[5-9]|380|43[89]|44[5-9]|45[0-5]|61[6-9]|620|77[45])$",
    link_pattern: "/UploadedDocuments/adminexam/files/(MO|SP)20(2[2-9])%20QP/[^/]+\\.pdf$",
    exclude_pattern: EXCLUDE, max_pages: 30, min_year: 2022,
    programs: [
      { name: "Computer Science & Engineering", level: "ug", match: "QP/(CS|IT|AI)\\s?\\d" },
      { name: "Electronics & Communication Engineering", level: "ug", match: "QP/EC\\s?\\d" },
      { name: "Electrical & Electronics Engineering", level: "ug", match: "QP/EE\\s?\\d" },
      { name: "Mechanical Engineering", level: "ug", match: "QP/ME\\s?\\d" },
      { name: "Civil & Environmental Engineering", level: "ug", match: "QP/CE\\s?\\d" },
      { name: "Production Engineering", level: "ug", match: "QP/PE\\s?\\d" },
      { name: "Management (BBA / MBA)", level: "pg", match: "QP/MT\\s?\\d" },
      { name: "BCA / MCA", level: "ug", match: "QP/CA\\s?\\d" },
      { name: "Mathematics", level: "ug", match: "QP/MA\\s?\\d" },
      { name: "Architecture", level: "ug", match: "QP/AR\\s?\\d" },
      { name: "Bio-Engineering", level: "ug", match: "QP/BE\\s?\\d" },
    ],
    variant_rules: [
      { match: "/MO20\\d\\d QP/.*_MID", variant: "Monsoon mid-semester" }, { match: "/MO20\\d\\d QP/", variant: "Monsoon end-semester" },
      { match: "/SP20\\d\\d QP/.*_MID", variant: "Spring mid-semester" }, { match: "/SP20\\d\\d QP/", variant: "Spring end-semester" },
    ],
    row_selector: "tr", label_selector: "td:first-of-type",
    auto_publish: true, enabled: true,
  },
  {
    body: "North Bengal University, Darjeeling",
    name: "University of North Bengal old question papers (exam.nbu.ac.in) — ZIP sets",
    url: "https://exam.nbu.ac.in/PreviousYearQuestions.aspx",
    link_pattern: "ipForward\\.aspx\\?APP_ID=19/nbuexam/questionpaper/20\\d\\d/(UG|PG|MCA|LLB)_20\\d\\d\\.zip$",
    exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2020,
    programs: [{ name: "Undergraduate (UG)", level: "ug", match: "/UG_20" }, { name: "Postgraduate (PG)", level: "pg", match: "/PG_20" }, { name: "MCA", level: "pg", match: "/MCA_20" }, { name: "LLB", level: "ug", match: "/LLB_20" }],
    auto_publish: false, enabled: false, // sets of many files; names inside vary — Inbox first
  },
  {
    body: "Mahatma Gandhi University, Kottayam",
    name: "MG University Kerala previous question papers (mgu.ac.in) — CBCSS UG",
    url: "https://www.mgu.ac.in/examinations/previous-question-papers-2/",
    follow_pattern: "mgu\\.ac\\.in/examinations/previous-question-papers-2/(cbcss|cbcss-private|other-u-g-semester-wise-courses)/$",
    link_pattern: "/uploads/20\\d\\d/\\d\\d/\\d{3,6}-[^/]+\\.pdf(\\?.*)?$",
    exclude_pattern: EXCLUDE + "|Institutional|approval|Refund|Public-Services|ADMIN|_A\\d-",
    max_pages: 4,
    programs: [
      { name: "B.Com", level: "ug", match: "/\\d+-B\\.?COM\\b" }, { name: "BBA", level: "ug", match: "/\\d+-BBA\\b" },
      { name: "BSW", level: "ug", match: "/\\d+-BSW\\b" }, { name: "BA / B.Sc", level: "ug", match: "/\\d+-B(A|SC)\\b" },
    ],
    variant_rules: [{ match: ".", year: 0 }], // the address only says when it was uploaded: the year is read from the paper, in the Inbox
    auto_publish: false, enabled: true,
  },
  {
    body: "Tamil Nadu Open University, Chennai",
    name: "TNOU previous year question papers (tnou.ac.in) — programme sets",
    url: "https://www.tnou.ac.in/previousyearquestion.php",
    follow_pattern: "tnou\\.ac\\.in/(previousyearquestion[a-z]*20\\d\\d|pqp[a-z]{3}2\\d)\\.php$",
    link_pattern: "/Documents/.*TEE.*\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 8, min_year: 2021,
    programs: [
      { name: "MBA", level: "pg", match: "\\bMBA\\b" }, { name: "MCA", level: "pg", match: "\\bMCA\\b" }, { name: "M.Com", level: "pg", match: "\\bM\\.?\\s?COM\\b" },
      { name: "M.Sc", level: "pg", match: "\\bM\\.?\\s?SC\\b" }, { name: "MA", level: "pg", match: "\\bM\\.?A\\.?\\s" }, { name: "B.Ed", level: "pg", match: "\\bB\\.?\\s?ED\\b" },
      { name: "BBA", level: "ug", match: "\\bBBA\\b" }, { name: "BCA", level: "ug", match: "\\bBCA\\b" }, { name: "B.Com", level: "ug", match: "\\bB\\.?\\s?COM\\b" },
      { name: "B.Sc", level: "ug", match: "\\bB\\.?\\s?SC\\b" }, { name: "BA", level: "ug", match: "\\bB\\.?A\\.?\\s" },
    ],
    variant_rules: [{ match: "TEE\\s*(FEB|FEBRUARY|JAN)", variant: "February TEE" }, { match: "TEE\\s*(JUL|JULY|JUN|JUNE)", variant: "July TEE" }, { match: "TEE\\s*DEC", variant: "December TEE" }],
    auto_publish: false, enabled: true, // one file per programme: split into papers, checked in the Inbox
  },
  {
    body: "Alagappa University, Alagappa Nagar, Karaikudi",
    name: "Alagappa University question papers (mis.alagappauniversity.ac.in) — university, distance, affiliated and collaborative",
    url: "https://mis.alagappauniversity.ac.in/siteClient/examinations/examQuestions.php",
    // "uploads/distance/2023_December_UG_B.C.A_B.C.A.pdf": one file per programme and session, every paper in it
    link_pattern: "/siteAdmin/exam-admin/uploads/(regular|affiliated|collaborative|distance|online)/20\\d\\d_[A-Za-z]+_(UG|PG|M\\.Phil)[^/]*\\.pdf$",
    exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2019,
    programs: [
      { name: "MBA", level: "pg", match: "_PG[^_]*_[^_]*(?<![A-Za-z])M\\.?\\s?B\\.?\\s?A(?![A-Za-z])" }, { name: "MCA", level: "pg", match: "_PG[^_]*_[^_]*(?<![A-Za-z])M\\.?\\s?C\\.?\\s?A(?![A-Za-z])" },
      { name: "M.Com", level: "pg", match: "_PG[^_]*_[^_]*(?<![A-Za-z])M\\.?\\s?Com(?![A-Za-z])" }, { name: "M.Sc", level: "pg", match: "_PG[^_]*_[^_]*(?<![A-Za-z])M\\.?\\s?Sc(?![A-Za-z])" },
      { name: "MA", level: "pg", match: "_PG[^_]*_[^_]*(?<![A-Za-z])M\\.?\\s?A(?![A-Za-z])" }, { name: "M.Phil", level: "pg", match: "_M\\.Phil_" },
      { name: "BBA", level: "ug", match: "_UG[^_]*_[^_]*(?<![A-Za-z])B\\.?\\s?B\\.?\\s?A(?![A-Za-z])" }, { name: "BCA", level: "ug", match: "_UG[^_]*_[^_]*(?<![A-Za-z])B\\.?\\s?C\\.?\\s?A(?![A-Za-z])" },
      { name: "B.Com", level: "ug", match: "_UG[^_]*_[^_]*(?<![A-Za-z])B\\.?\\s?Com(?![A-Za-z])" }, { name: "B.Sc", level: "ug", match: "_UG[^_]*_[^_]*(?<![A-Za-z])B\\.?\\s?Sc(?![A-Za-z])" },
      { name: "BA", level: "ug", match: "_UG[^_]*_[^_]*(?<![A-Za-z])B\\.?\\s?A(?![A-Za-z])" },
    ],
    // the same course runs in several streams, each with its own papers and codes: the stream goes in the session name
    variant_rules: ([["regular", "University departments"], ["affiliated", "Affiliated colleges"], ["collaborative", "Collaborative programmes"],
      ["distance", "Distance education"], ["online", "Online programmes"]] as const).map(([f, label]) => ({ match: `/uploads/${f}/(20\\d\\d)_([A-Za-z]+)_`, variant: `$2 exam · ${label}`, year: "$1" })),
    adapter_cfg: { split: "auto" }, // every file holds many papers: cut each into its papers straight away
    auto_publish: true, enabled: true,
  },
  {
    body: "Aliah University, Kolkata",
    name: "Aliah University admission test papers (aliah.ac.in)",
    url: "https://aliah.ac.in/previous-years-question-papers",
    link_pattern: "/(auat20\\d\\d_Q|upload/media)/[^/]+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2022,
    programs: [{ name: "Admission Test (AUAT)", level: "entrance", match: "." }],
    default_program: "Admission Test (AUAT)",
    row_selector: "tr", label_selector: "td:nth-of-type(2)",
    auto_publish: true, enabled: false,
  },
  {
    body: "Bhakta Kavi Narsinh Mehta University",
    name: "BKNMU Junagadh old question papers (bknmu.edu.in) — folder archive",
    url: "https://bknmu.edu.in/DirectoryBrowserOLDQuestionPaper.aspx",
    adapter: "tree",
    follow_pattern: "bknmu\\.edu\\.in/DirectoryBrowserOLDQuestionPaper\\.aspx\\?path=",
    link_pattern: "/BulkUpload/OLDQuestionPaper/.+\\.pdf$", exclude_pattern: EXCLUDE, min_year: 2022,
    programs: [
      { name: "B.A.", level: "ug", match: "(^|[>/ ])B\\.?A\\.?(\\s|-|$|/|SEM)" }, { name: "B.Com", level: "ug", match: "B\\.?\\s?COM" },
      { name: "B.Sc", level: "ug", match: "B\\.?\\s?SC" }, { name: "BBA", level: "ug", match: "\\bBBA\\b" }, { name: "BCA", level: "ug", match: "\\bBCA\\b" },
      { name: "M.A.", level: "pg", match: "(^|[>/ ])M\\.?A\\.?(\\s|-|$|/)" }, { name: "M.Com", level: "pg", match: "M\\.?\\s?COM" },
      { name: "M.Sc", level: "pg", match: "M\\.?\\s?SC" }, { name: "B.Ed", level: "pg", match: "B\\.?\\s?ED\\b" }, { name: "LLB", level: "ug", match: "\\bLL\\.?B\\b" },
    ],
    variant_rules: [{ match: "MARCH|APRIL|MAY", variant: "March-April exam" }, { match: "OCT|NOV|DEC", variant: "October-November exam" }, { match: "JAN|FEB", variant: "January exam" }],
    subject_rules: [{ match: "^[^A-Za-z0-9]*(.+?)\\s*$", subject: "$1" }], label_selector: "&",
    auto_publish: true, enabled: true,
  },
  {
    body: "Veer Narmad South Gujarat University, Surat",
    name: "VNSGU Surat old question papers (vnsgu.ac.in) — folder archive",
    url: "https://vnsgu.ac.in/Home/DocumentBrowser?type=oldquestionpapers",
    adapter: "tree", adapter_cfg: { attr: "data-path", url: "/Home/GetFolderItems?type=oldquestionpapers&path={v}" },
    link_pattern: "/uploads/oldquestionpapers/.+\\.pdf$", exclude_pattern: EXCLUDE, min_year: 2022,
    programs: [
      { name: "B.A.", level: "ug", match: "> B\\.?A\\b(?!\\.?\\s?LL)" }, { name: "B.Com", level: "ug", match: "> B\\.?\\s?COM" },
      { name: "B.Sc", level: "ug", match: "> B\\.?\\s?SC" }, { name: "BBA", level: "ug", match: "> BBA" }, { name: "BCA", level: "ug", match: "> BCA" },
      { name: "M.A.", level: "pg", match: "> M\\.?A\\b" }, { name: "M.Com", level: "pg", match: "> M\\.?\\s?COM" }, { name: "M.Sc", level: "pg", match: "> M\\.?\\s?SC" },
    ],
    variant_rules: [{ match: "MARCH|APRIL", variant: "March-April exam" }, { match: "OCTOBER|NOVEMBER", variant: "October-November exam" }],
    auto_publish: false, enabled: true, // files are named by number: their header names the subject; checked in the Inbox first
  },
  {
    body: "Utkal University, Bhubaneswar",
    name: "Utkal University question bank (utkaluniversity.ac.in)",
    url: "https://utkaluniversity.ac.in/question-bank-2/",
    link_pattern: "/wp-content/uploads/20\\d\\d/\\d\\d/[^/]+\\.pdf$", exclude_pattern: EXCLUDE + "|Book-notice|IT-Policy", max_pages: 1, min_year: 2018,
    programs: [{ name: "M.Tech (CSE)", level: "pg", match: "M\\.?Tech" }, { name: "M.A.", level: "pg", match: "\\bMA[- ]|M\\.A\\." }, { name: "UG (Honours)", level: "ug", match: "DSE|Semester Examination" }],
    row_selector: "tr", label_selector: "td:nth-of-type(2)",
    auto_publish: false, enabled: false,
  },
  // ---- state public service commissions (official pages; new bodies in "Govt Jobs")
  {
    body: "Kerala Public Service Commission",
    create: { category_id: "govt-jobs", short_name: "Kerala PSC", state: "Kerala", website: "https://www.keralapsc.gov.in" },
    name: "Kerala PSC previous question papers (keralapsc.gov.in) — the list holds 2014–2016",
    url: "https://www.keralapsc.gov.in/previous-question-papers?tid=All&page=0",
    follow_pattern: "keralapsc\\.gov\\.in/previous-question-papers\\?tid=All&page=\\d+$",
    link_pattern: "/sites/default/files/[^/]+/[^/]+\\.pdf$", exclude_pattern: EXCLUDE + "|authorised-signatory", max_pages: 70, min_year: 2014,
    programs: [{ name: "Recruitment exams", level: "exam", match: "." }], default_program: "Recruitment exams",
    variant_rules: [{ match: "/(\\d{1,4})-(20\\d\\d)\\.pdf$", variant: "Paper code $1/$2" }],
    default_language: "English + Malayalam",
    row_selector: "tr", label_selector: "td.views-field-title", heading_selector: "td.views-field-field-year-category",
    auto_publish: true, enabled: true,
  },
  {
    body: "Tamil Nadu Public Service Commission",
    create: { category_id: "govt-jobs", short_name: "TNPSC", state: "Tamil Nadu", website: "https://tnpsc.gov.in" },
    name: "TNPSC descriptive question papers (tnpsc.gov.in)",
    url: "https://tnpsc.gov.in/English/descriptive-questions.html",
    link_pattern: "/static_pdf/anskeys/[^/]+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2022,
    exam_from_heading: true,
    subject_rules: [{ match: "^\\s*\\d+\\s*\\.\\s*(.+)$", subject: "$1" }],
    row_selector: "tr", heading_selector: "td:nth-of-type(1), td:nth-of-type(4)",
    auto_publish: true, enabled: true,
  },
  {
    body: "Tamil Nadu Public Service Commission",
    create: { category_id: "govt-jobs", short_name: "TNPSC", state: "Tamil Nadu", website: "https://tnpsc.gov.in" },
    name: "TNPSC objective question papers without answers (tnpsc.gov.in)",
    url: "https://tnpsc.gov.in/English/question_paper_withoutkey.html",
    link_pattern: "/static_pdf/otwoanskeys/[^/]+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2022,
    exam_from_heading: true,
    subject_rules: [{ match: "^(.+?)\\s*\\(\\s*Sub\\.?\\s*Code\\s*:?\\s*\\d+\\s*\\)\\s*$", subject: "$1" }],
    row_selector: "tr", heading_selector: "td:nth-of-type(2)",
    auto_publish: true, enabled: true,
  },
  {
    body: "Uttarakhand Public Service Commission",
    create: { category_id: "govt-jobs", short_name: "UKPSC", state: "Uttarakhand", website: "https://psc.uk.gov.in" },
    name: "UKPSC old question papers (psc.uk.gov.in)",
    url: "https://psc.uk.gov.in/candidate-corner/oldquestionpaper",
    link_pattern: "/uploads/oldquestionpaper/[^/]+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2018,
    exam_from_heading: true,
    row_selector: "tr", label_selector: "td:nth-of-type(3)", heading_selector: "td:nth-of-type(2)",
    auto_publish: false, enabled: false, // page layout not seen yet (it was down when checked): Inbox first
  },
  {
    body: "Haryana Public Service Commission",
    create: { category_id: "govt-jobs", short_name: "HPSC", state: "Haryana", website: "https://hpsc.gov.in" },
    name: "HPSC previous year question papers (hpsc.gov.in)",
    url: "https://hpsc.gov.in/en-us/Previous-Question-Papers",
    follow_pattern: "hpsc\\.gov\\.in/en-us/Previous-Question-Papers/[A-Za-z0-9-]+-20(1[8-9]|2\\d)$",
    link_pattern: "/Portals/0/.+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 12, min_year: 2018,
    programs: [
      { name: "HCS (Executive Branch) & Allied Services", level: "exam", match: "\\bHCS\\b" },
      { name: "Assistant Professor (College Cadre)", level: "exam", match: "Assistant Professor" },
      { name: "Post Graduate Teacher (PGT)", level: "exam", match: "Post Graduate Teachers?|\\bPGT\\b" },
    ],
    exam_from_heading: true,
    variant_rules: [{ match: "Prelim", variant: "Preliminary" }, { match: "Main", variant: "Main" }, { match: "Subject Knowledge Test|\\bSKT\\b", variant: "Subject Knowledge Test" }],
    subject_rules: [{ match: "(?:Assistant Professor|Post Graduate Teachers?)[^-]*-\\s*([^()]+?)\\s*(?:\\(|held|$)", subject: "$1" }],
    auto_publish: true, enabled: false,
  },
  {
    body: "Jammu and Kashmir Services Selection Board",
    create: { category_id: "govt-jobs", short_name: "JKSSB", state: "Jammu and Kashmir", website: "https://jkssb.nic.in" },
    name: "JKSSB previous year question papers (jkssb.nic.in)",
    url: "https://jkssb.nic.in/QP.html",
    link_pattern: "/[Pp]df/[^/]+\\.pdf$", exclude_pattern: EXCLUDE + "|Advance_Notice|Calendar", max_pages: 1, min_year: 2018,
    programs: [{ name: "Recruitment exams", level: "exam", match: "." }], default_program: "Recruitment exams",
    subject_rules: [{ match: "^(.+?)\\s*-\\s*(19|20)\\d{2}\\s*$", subject: "$1" }],
    row_selector: "li", label_selector: "&",
    auto_publish: true, enabled: true,
  },
  {
    body: "Council for the Indian School Certificate Examinations",
    create: { category_id: "school-boards", short_name: "CISCE", website: "https://cisce.org" },
    name: "ICSE (Class 10) board papers (collegedekho.com) — CISCE doesn't publish past papers; retyped, questions only",
    url: "https://www.collegedekho.com/icse-class-10-previous-year-question-papers-brd",
    follow_pattern: "collegedekho\\.com/icse-class-10-[a-z0-9-]+-previous-year-question-papers?-brd$",
    link_pattern: "^/media/uploads/20\\d\\d/\\d\\d/\\d\\d/[^/]+\\.pdf$", // tested on the address path (static. / media.collegedekho.com)
    exclude_pattern: EXCLUDE + "|specimen|sample|solution|marking", max_pages: 40, min_year: 2016,
    programs: [{ name: "Class 10", level: "school", match: "." }], default_program: "Class 10",
    // "011-eng1-2017.pdf", "icse-2023-011-eng1.pdf": the year in the file name (the folder date is only when it was uploaded)
    variant_rules: [{ match: "/uploads/\\d{4}/\\d\\d/\\d\\d/[^/]*?(20[12]\\d)[^/]*\\.pdf", year: "$1" }],
    default_variant: "Board exam", mode: "rebuild", auto_publish: true, enabled: true,
  },
  {
    body: "Council for the Indian School Certificate Examinations",
    create: { category_id: "school-boards", short_name: "CISCE", website: "https://cisce.org" },
    name: "ISC (Class 12) board papers (collegedekho.com) — CISCE doesn't publish past papers; retyped, questions only",
    url: "https://www.collegedekho.com/isc-class-12-previous-year-question-papers-brd",
    follow_pattern: "collegedekho\\.com/isc-class-12-[a-z0-9-]+-previous-year-question-papers?-brd$",
    link_pattern: "^/media/uploads/20\\d\\d/\\d\\d/\\d\\d/[^/]+\\.pdf$", // tested on the address path (static. / media.collegedekho.com)
    exclude_pattern: EXCLUDE + "|specimen|sample|solution|marking", max_pages: 40, min_year: 2016,
    programs: [{ name: "Class 12", level: "school", match: "." }], default_program: "Class 12",
    // "011-eng1-2017.pdf", "icse-2023-011-eng1.pdf": the year in the file name (the folder date is only when it was uploaded)
    variant_rules: [{ match: "/uploads/\\d{4}/\\d\\d/\\d\\d/[^/]*?(20[12]\\d)[^/]*\\.pdf", year: "$1" }],
    default_variant: "Board exam", mode: "rebuild", auto_publish: true, enabled: true,
  },
  // ---- University of Delhi: colleges' own question paper pages (each college is part of DU)
  {
    body: "University of Delhi",
    name: "DU — Sri Aurobindo College library question papers (aurobindo.du.ac.in)",
    url: "https://www.aurobindo.du.ac.in/question-papers",
    link_pattern: "/images/pdf/semester/.+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2022,
    programs: [
      { name: "B.A. (Hons.) English", match: "/semester/b\\.a\\. ?\\(h\\) english/" }, { name: "B.A. (Hons.) Hindi", match: "/semester/b\\.a\\. ?\\(h\\) hindi/" },
      { name: "B.A. (Hons.) Political Science", match: "/semester/b\\.a\\. ?\\(h\\) political science/" }, { name: "B.A. (Programme)", match: "/semester/b\\. ?a\\. prog/" },
      { name: "B.Com (Hons.)", match: "/semester/b\\.com\\. ?\\(h\\)/" }, { name: "B.Com (Programme)", match: "/semester/b\\.com\\. ?\\(p\\)/" },
      { name: "B.Sc. (Hons.) Electronics", level: "ug", match: "/semester/b\\.sc\\. ?\\(h\\) electronics/" },
      { name: "B.Sc. Life Science", level: "ug", match: "/semester/b\\.sc\\. life science/" }, { name: "B.Sc. Physical Science", level: "ug", match: "/semester/b\\.sc\\. physical science/" },
      { name: "Generic Electives (GE)", match: "/semester/generic elective/" }, { name: "Skill Enhancement Courses (SEC)", match: "/semester/skill enhancement courses/" },
      { name: "Value Added Courses (VAC)", level: "ug", match: "/semester/value added courses/" }, { name: "Ability Enhancement Courses (AEC)", level: "ug", match: "/semester/ability-enhancement-courses/" },
    ],
    variant_rules: [{ match: "/semester viii/", variant: "Semester VIII" }, { match: "/semester vii/", variant: "Semester VII" }, { match: "/semester vi/", variant: "Semester VI" }, { match: "/semester iv/", variant: "Semester IV" }, { match: "/semester iii/", variant: "Semester III" }, { match: "/semester ii/", variant: "Semester II" }, { match: "/semester v/", variant: "Semester V" }, { match: "/semester i/", variant: "Semester I" }],
    auto_publish: true, enabled: true,
  },
  {
    body: "University of Delhi",
    name: "DU — Lady Shri Ram College question papers (lsr.edu.in)",
    url: "https://lsr.edu.in/students/previous-year-question-papers/",
    link_pattern: "/wp-content/uploads/20\\d\\d/\\d\\d/[^/]*(Sem|Semester)[^/]*\\.pdf$", exclude_pattern: EXCLUDE + "|Prospectus", max_pages: 1, min_year: 2021,
    variant_rules: [{ match: "Sem(ester)?-8-", variant: "Semester VIII" }, { match: "Sem(ester)?-7-", variant: "Semester VII" }, { match: "Sem(ester)?-6-", variant: "Semester VI" }, { match: "Sem(ester)?-5-", variant: "Semester V" }, { match: "Sem(ester)?-4-", variant: "Semester IV" }, { match: "Sem(ester)?-3-", variant: "Semester III" }, { match: "Sem(ester)?-2-", variant: "Semester II" }, { match: "Sem(ester)?-1-", variant: "Semester I" }],
    auto_publish: false, enabled: true, // one file per programme subject: split into papers, Inbox first
  },
  {
    body: "Mangalore University, Mangalore",
    name: "Mangalore University PG question papers 2018 (mangaloreuniversity.ac.in)",
    url: "https://www.mangaloreuniversity.ac.in/question-papers-2018",
    link_pattern: "/sites/default/files/qp/20\\d\\d/.+\\.pdf$", exclude_pattern: EXCLUDE, max_pages: 1, min_year: 2018,
    programs: [{ name: "M.A.", level: "pg", match: "/qp/20\\d\\d/M\\.?A/" }, { name: "M.Sc", level: "pg", match: "/qp/20\\d\\d/M\\.?Sc/" }, { name: "M.Com", level: "pg", match: "/qp/20\\d\\d/M\\.?Com/" }, { name: "MBA", level: "pg", match: "/qp/20\\d\\d/MBA/" }],
    auto_publish: false, enabled: true, // files are named by code: the header names the subject; Inbox first
  },
  // JAC doesn't put its past papers online. This site has scans of the printed booklets and no terms against reuse. Every file was
  // opened by hand (23 Dec 2026): these 40 are real JAC booklets, but students' own copies, many with their ticks on them; the
  // owner chose to publish them as they are. Left out: the site's 2023 papers for Class 8 and 9 (JCERT solved papers, "not to
  // be republished"), its Class 10 ones for 2025 (typed by another website) and Class 12 (already on Rewind). Filed as scans:
  // ~36 pages each, and retyping them would run on paid AI.
  ...([
    ["Class 8", "jac-board-class-8-previous-year-question-papers", "(jac-class-8-(hindi|science|social-science|mathematics)-2025|JAC-Class-8-(Hindi|English|Math|Science|Social-Science|Sanskrit)-2024)"],
    ["Class 9", "jac-class-9-previous-year-question-papers", "(ix_(hindi|eng|math|science|sst)_2025|JAC-9-[a-z-]+-Papers-20(22|24))"],
    ["Class 11", "jac-class-11-previous-year-question-papers", "(xi_[a-z_]+_2025|JAC-11-[a-z-]+-Papers?-20(23|24))"],
  ] as const).map(([cls, page, files]): Def => ({
    body: "Jharkhand Academic Council", name: `JAC ${cls} past papers (jacboardsolutions.com) — scans of the printed booklets`,
    url: `https://jacboardsolutions.com/${page}/`, link_pattern: `/wp-content/uploads/(20\\d\\d/\\d\\d/)?${files}\\.pdf$`, exclude_pattern: "(answer|solved|model|[-_]key)",
    programs: [{ name: cls, level: "school", match: "." }], default_program: cls,
    subject_rules: ([["hindi[-_ ]?a|ix_hindi_2025", "Hindi A"], ["hindi[-_ ]?b", "Hindi B"], ["hindi[-_ ]core", "Hindi Core"], ["hindi", "Hindi"], ["eng(lish)?[-_ ]elective", "English Elective"], ["eng(lish)?[-_ ]core", "English Core"], ["eng", "English"],
      ["math", "Mathematics"], ["social[-_ ]science|sst", "Social Science"], ["political", "Political Science"], ["computer|cms", "Computer Science"], ["phys", "Physics"], ["chem", "Chemistry"], ["econom", "Economics"], ["history", "History"], ["sanskrit", "Sanskrit"], ["science", "Science"]] as const)
      .map(([match, subject]) => ({ match, subject, on: "url" as const })),
    variant_rules: [{ match: "(20\\d\\d)\\.pdf", year: "$1" }, { match: "JAC-9-.*-2022", variant: "Term I" }, { match: "eng_core_arts", variant: "Main exam (Arts)" }, { match: "eng_core_2025", variant: "Main exam (Science/Commerce)" }], adapter_cfg: { split: "never" }, default_language: "Hindi + English", min_year: 2022, auto_publish: true, enabled: true,
  })),
  // RTU doesn't put its past papers online. SKIT Jaipur's digital library (an open folder list, robots.txt allows it) has clean
  // scans of them, 2006-2026, most files a whole session's papers. Named by the printed header, read free (header: "rtu").
  {
    body: "Rajasthan Technical University, Kota", name: "RTU MBA question papers (SKIT Jaipur digital library)",
    url: "https://digilib.skit.ac.in/Papers/MBA/", adapter: "tree", adapter_cfg: { split: "auto", header: "rtu", rewalkDays: 30 },
    follow_pattern: "/Papers/MBA/.+/$", link_pattern: "/Papers/MBA/.+\\.(pdf|zip)$", min_year: 2006,
    programs: [{ name: "MBA", level: "pg", match: "." }], default_program: "MBA", variant_rules: [{ match: "([1-4])(st|nd|rd|th) sem", variant: "Semester $1" }],
    subject_rules: ([["^AIT for Managers", "IT for Managers"], ["^Employement Laws", "Employment Laws"], ["^Fundamentals ?(of)? ?Management$", "Fundamentals of Management"], ["^International Human$", "International Human Resource Management"],
      ["^Multi ?[-—].*Media Management", "Multi-Media Management"], ["^New Enterprise and Innovation", "New Enterprise and Innovation Management"], ["^Operations? Research$", "Operations Research"], ["^Operations? Management II$", "Operations Management II"],
      ["^Prajert Management", "Project Management"], ["^Quantitative Techniques?$", "Quantitative Techniques"], ["^Retail Recruitment", "Recruitment and Selection"], ["^Sales Distribution and Logistics$", "Sales Distribution and Logistics Management"], ["^Business Ethics & Corporate Governance", "Business Ethics & Corporate Governance"],
      ["^Training & Organi[sz]ational Development", "Training & Organisational Development"]] as const).map(([match, subject]) => ({ match, subject })),
    auto_publish: true, enabled: true,
  },
  {
    body: "Rajasthan Technical University, Kota", name: "RTU B.Tech question papers (SKIT Jaipur digital library)",
    url: "https://digilib.skit.ac.in/Papers/", adapter: "tree", adapter_cfg: { split: "auto", header: "rtu", rewalkDays: 30, names: RTU_BTECH },
    follow_pattern: "/Papers/(?!MBA).+/$", link_pattern: "/Papers/(?!MBA).+\\.(pdf|zip)$", min_year: 2006,
    exclude_pattern: "(III_CS-IT_2012|CS_IV SEM_2012|CS_VSEM_2011|CS VI SEM 2012|EE IV SEM 2012|EE VI SEM 2012|EC 6 SEM 2012)/[^/]*\\d\\.pdf|/scan\\.pdf|/paloda\\.pdf", // a file per page: they would go up as one-page papers
    programs: ([["1ST YEAR", "1st Year"], ["(CS-IT|IT) PAPERS", "Computer Science & IT"], ["EC PAPERS", "Electronics & Communication"], ["EE PAPERS", "Electrical"], ["ME PAPERS", "Mechanical"], ["CIVIL PAPERS", "Civil"]] as const)
      .map(([match, name]) => ({ name: `B.Tech ${name}`, level: "ug", match: `/Papers/${match}` })),
    variant_rules: [{ match: "([1-8])(st|nd|rd|th) sem", variant: "Semester $1" }],
    auto_publish: true, enabled: true,
  },
  {
    body: "Joint Entrance Examination (Main)", name: "JEE Main question papers 2020-2025 (NTA archive, nta.ac.in)",
    url: "https://nta.ac.in/Downloads", adapter: "list", adapter_cfg: { split: "never", links: JEE_MAIN },
    link_pattern: "\\.pdf$", min_year: 2020, programs: [{ name: "JEE Main", level: "exam", match: "." }], default_program: "JEE Main",
    subject_rules: ["B.E./B.Tech.", "B.Arch & B.Planning", "B.Arch.", "B.Planning"].map((x) => ({ match: `^${x.replace(/\./g, "\\.")} \\|`, subject: x })),
    variant_rules: [{ match: "\\| (Session \\d · [^|]+) \\| (20\\d\\d) \\|", variant: "$1", year: "$2" }, ...JEE_LANGS.map((x) => ({ match: `\\| ${x.replace(/\+/g, "\\+")}\\s*$`, language: x }))],
    auto_publish: true, enabled: true,
  },
  // UP Board doesn't put its past papers online (only model papers). PYQ Online's UP Board site has scans of the printed papers,
  // 2011 to now, named by the code printed on them ("hindi-801-fa-2026"). Every cover was read against its name (28 Dec 2026).
  // Left out: model, half-yearly, pre-board and unit tests, and papers the site typed itself (they carry a date, "-141124-").
  // Filed as scans: the owner allows it, and retyping Hindi and maths scans would run on paid AI.
  ...([["Class 10", "10", ""], ["Class 12", "12", "up-board-class-12.html"]] as const).map(([cls, n, page]): Def => ({
    body: "Uttar Pradesh Madhyamik Shiksha Parishad",
    create: { category_id: "school-boards", short_name: "UP Board", name_hi: "उत्तर प्रदेश माध्यमिक शिक्षा परिषद", state: "Uttar Pradesh", website: "https://upmsp.edu.in" },
    name: `UP Board ${cls} past papers (upboardonline.com) — scans of the printed papers`, url: `https://www.upboardonline.com/${page}`,
    permission: "Owner permission via WhatsApp, 4 Nov 2026 (PYQ Online, who also run upboardonline.com; the message is noted on the jharkhandstudy.com sources): all their papers may be downloaded and used.",
    rewrite_from: "(/papers/.+)\\.html$", rewrite_to: "$1.pdf",
    link_pattern: `/papers/up-board-class-${n}-.+-20\\d\\d\\.pdf$`,
    exclude_pattern: "-(model-paper|half-yearly|hy|pb|pre-board|qtr|quarterly|quaterly|ft|ut\\d|\\d{6,8}|answer|syllabus)-" + UP_NOT,
    programs: [{ name: cls, level: "school", match: "." }], default_program: cls, subject_rules: UP_SUBJECTS[n].map(([match, subject]) => ({ match: `class-${n}-(${match})-`, subject, on: "url" as const })),
    variant_rules: UP_SETS, adapter_cfg: { split: "never" }, default_language: "Hindi + English", min_year: 2011, auto_publish: true, enabled: false, // the site turns GitHub's servers away
    // (HTTP 403, 28 Dec 2026), so its 1,055 papers were filed once from checked copies. New ones: admin → crawler, through a browser
  })),
  // Bihar Board only publishes model papers; PYQ Online's Bihar site has scans of the printed ones. Filed once (scripts/biharBoard.ts)
  // after covering that site's address and advert on the pages, so this has no list to crawl: it would file them with the marks on.
  {
    body: "Bihar School Examination Board",
    create: { category_id: "school-boards", short_name: "Bihar Board", name_hi: "बिहार विद्यालय परीक्षा समिति", state: "Bihar", website: "https://biharboardonline.com" },
    name: "Bihar Board past papers (bsebstudy.com) — scans of the printed papers", url: "https://www.bsebstudy.com/",
    permission: "Owner permission via WhatsApp, 4 Nov 2026 (PYQ Online, who also run bsebstudy.com; the message is noted on the jharkhandstudy.com sources): all their papers may be downloaded and used.",
    adapter: "list", adapter_cfg: { split: "never" }, link_pattern: "/papers/.+\\.pdf$", min_year: 2015,
    programs: BIHAR_CLASSES.map((name) => ({ name, level: name.startsWith("Class") ? "school" : "diploma", match: `${name.replace(/\./g, "\\.")} \\|` })),
    subject_rules: BIHAR_SUBJECTS.map((subject) => ({ match: `\\| ${subject.replace(/[()]/g, "\\$&")} \\|`, subject })),
    variant_rules: [{ match: "\\| ([^|]+ exam[^|]*) \\| (20\\d\\d) \\|", variant: "$1", year: "$2" }, ...BIHAR_LANGS.map((x) => ({ match: `\\| ${x.replace(/\+/g, "\\+")}\\s*$`, language: x }))],
    default_language: "Hindi + English", auto_publish: true, enabled: false,
  },
];

// ---- save them
const sb = process.argv[1]?.endsWith("sources.ts") ? coreClient(null) : (null as never);
const one = async <T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };
async function main() {
  const only = process.argv.slice(2);
  for (const d of SOURCES.filter((x) => !only.length || only.some((o) => x.url.includes(o)))) {
    let body = await one(sb.from("bodies").select("id,name").eq("name", d.body).maybeSingle()) as { id: string } | null;
    for (const a of d.aliases || []) if (!body) body = await one(sb.from("bodies").select("id,name").ilike("name", a).limit(1).maybeSingle()) as { id: string } | null;
    if (!body && d.create) { // a new exam body in the catalogue, shaped like the others in its section
      const like = await one(sb.from("bodies").select("kind").eq("category_id", d.create.category_id).limit(1).maybeSingle()) as { kind: string } | null;
      body = (await one(sb.from("bodies").insert({ category_id: d.create.category_id, kind: like?.kind || "board", name: d.body, short_name: d.create.short_name, name_hi: d.create.name_hi || null, state: d.create.state || null, website: d.create.website || null, source: "crawler", active: true }).select("id").single())) as { id: string };
      console.log(`made ${d.body}`);
    }
    if (!body) { console.log(`SKIP ${d.name}: no body named "${d.body}"`); continue; }
    const progIds = new Map<string, string>();
    for (const [i, p] of (d.programs || []).entries()) {
      const have = await one(sb.from("programs").select("id,name").eq("body_id", body.id)) as { id: string; name: string }[]; // "B.A." is not added beside "BA"
      let row: { id: string } | undefined = have.find((x) => x.name === p.name) || have.find((x) => isCourse(p.name) && courseKey(x.name) === courseKey(p.name));
      if (!row) row = (await one(sb.from("programs").insert({ body_id: body.id, name: p.name, level: p.level || null, sort: i + 1, active: true }).select("id").single())) as { id: string };
      progIds.set(p.name, row.id);
    }
    const src = {
      name: d.name, url: d.url, body_id: body.id, default_program_id: d.default_program ? progIds.get(d.default_program) || null : null,
      link_pattern: d.link_pattern, follow_pattern: d.follow_pattern || null, exclude_pattern: d.exclude_pattern || null, include_pattern: d.include_pattern || null,
      max_pages: d.max_pages || 1,
      program_rules: [...(d.programs || []).map((p) => ({ match: p.match, program_id: progIds.get(p.name) })), ...(d.exam_from_heading ? [{ match: ".", program_id: "@heading" }] : [])],
      variant_rules: d.variant_rules || [], subject_rules: (d.subject_rules || []).map((r) => ({ match: r.match, subject: r.subject, ...(r.on ? { on: r.on } : {}), ...(r.program ? { program_id: progIds.get(r.program) } : {}) })),
      default_variant: d.default_variant || "Main exam", default_language: d.default_language || "English",
      auto_publish: d.auto_publish ?? false, auto_create_subjects: true, min_year: d.min_year ?? null, mode: d.mode || "file",
      row_selector: d.row_selector || null, label_selector: d.label_selector || null, heading_selector: d.heading_selector || null,
      enabled: d.enabled ?? false, last_status: "Try: new source", adapter: d.adapter || null,
      ...(d.permission ? { ignore_robots: true, permission_note: d.permission } : {}), ...(d.rewrite_from ? { rewrite_from: d.rewrite_from, rewrite_to: d.rewrite_to || "" } : {}),
    };
    const have = await one(sb.from("crawl_sources").select("id,enabled").eq("url", d.url).eq("body_id", body.id).maybeSingle()) as { id: string; enabled: boolean } | null;
    if (have) {
      // keep a reader's progress (where its walk stopped); only its settings are replaced
      const st = ((await one(sb.from("crawl_sources").select("adapter_state").eq("id", have.id).single())) as { adapter_state: Record<string, unknown> | null }).adapter_state || {};
      await one(sb.from("crawl_sources").update({ ...src, enabled: d.enabled ?? have.enabled, ...(d.adapter_cfg ? { adapter_state: { ...st, cfg: d.adapter_cfg } } : {}) }).eq("id", have.id).select("id"));
    } else await one(sb.from("crawl_sources").insert({ ...src, ...(d.adapter_cfg ? { adapter_state: { cfg: d.adapter_cfg } } : {}) }).select("id"));
    console.log(`${have ? "updated" : "added"} ${d.name} (${progIds.size} courses)`);
  }
}
if (process.argv[1]?.endsWith("sources.ts")) main().catch((e) => { console.error(e); process.exit(1); }); // not when imported (tests)
