// Two-year B.Ed (NCTE 2014 curriculum, used across Jharkhand): file names abbreviate the course titles
// ("UX-1-SEM-UND-DIS-AND-SUB-5", "Peda. of Phy. Sc. (7A)"). Map them to the standard titles so each course is one subject.
const BED: Array<[RegExp, string]> = [
  [/child\w*.{0,6}grow/, "Childhood and Growing Up"], [/\bcon\w*\s+ind\w*|contemporary/, "Contemporary India and Education"],
  [/learn\w*.{0,8}teach/, "Learning and Teaching"], [/lang\w*.{0,16}curr/, "Language across the Curriculum"],
  [/und\w*.{0,6}dis\w*.{0,10}sub/, "Understanding Disciplines and Subjects"], [/gen\w*.{0,6}sch\w*.{0,8}soc/, "Gender, School and Society"],
  [/know\w*.{0,8}curr/, "Knowledge and Curriculum"], [/assess/, "Assessment for Learning"], [/creat\w*\s+(an\s+)?inc|inclusive\s+sch/, "Creating an Inclusive School"],
  [/read\w*.{0,8}refl/, "Reading and Reflecting on Texts"], [/drama|art.{0,4}in.{0,4}edu/, "Drama and Art in Education"], [/\bict\b/, "Critical Understanding of ICT"],
  [/understanding.{0,4}the.{0,4}self|\bself\b/, "Understanding the Self"], [/health|yoga|phy\w*.{0,4}edu/, "Health, Yoga and Physical Education"], [/guid\w*.{0,6}couns/, "Guidance and Counselling"],
];
const PEDA: Array<[RegExp, string]> = [[/phy\w*.{0,4}sc/, "Physical Science"], [/bio\w*.{0,4}sc|bio\b/, "Biological Science"], [/soc\w*.{0,4}sc|\bss\b/, "Social Science"],
  [/math/, "Mathematics"], [/eng/, "English"], [/hin/, "Hindi"], [/sans/, "Sanskrit"], [/urdu/, "Urdu"], [/comm|com\b/, "Commerce"], [/econ|eco\b/, "Economics"], [/geo/, "Geography"], [/hist/, "History"], [/comp/, "Computer Science"]];
export function bedCourse(text: string): string | null {
  const t = text.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const part = /\bp\s*(2|ii)\b/.test(t) ? " (Part II)" : /\bp\s*(1|i)\b/.test(t) ? " (Part I)" : ""; // "P-II"; "PART-1" in a file name is the year
  if (/peda|teach\w*\s+of/.test(t)) { const sub = PEDA.find(([re]) => re.test(t.replace(/.*?(peda\w*|teach\w*\s+of)/, ""))); return sub ? `Pedagogy of ${sub[1]}${part}` : null; }
  const hit = BED.find(([re]) => re.test(t)); if (!hit) return null;
  // Knowledge and Curriculum comes in two parts: course 8-A (Part I, 2nd sem) and 8-B (Part II, 4th sem)
  if (hit[1] === "Knowledge and Curriculum" && !part) {
    if (/\b(8|viii)\s*b\b/.test(t)) return `${hit[1]} (Part II)`;
    if (/\b(8|viii)\s*a\b|curr\w*\s+1\b|\b(c|curriculum)\s*i\b/.test(t)) return `${hit[1]} (Part I)`;
  }
  return `${hit[1]}${part}`;
}
