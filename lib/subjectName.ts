// Tidies subject names the way students would search for them:
// "Phy (MN - 1A) (MN-1A)" → "Physics (MN-1A)", "Hist (504) (HIST-504)" → "History (HIST-504)", "economics" → "Economics".
const SHORT: Array<[RegExp, string]> = [
  [/^Phy\b\.?/i, "Physics"], [/^Chem\b\.?/i, "Chemistry"], [/^Eco\b\.?/i, "Economics"], [/^Hist\b\.?/i, "History"],
  [/^Eng\b\.?/i, "English"], [/^Bot\b\.?/i, "Botany"], [/^Zool?\b\.?/i, "Zoology"], [/^Phil\b\.?/i, "Philosophy"],
  [/^Maths?\b\.?/i, "Mathematics"], [/^Pol\.?\s?Sc\.?\b|^Polsc\b/i, "Political Science"], [/^Geog\b\.?/i, "Geography"],
  [/^Soc\b\.?/i, "Sociology"], [/^Psy\b\.?/i, "Psychology"], [/^Dig\.? Edu\b\.?/i, "Digital Education"], [/^English Comp$/i, "English Composition"],
];
export function cleanSubjectName(raw: string) {
  let t = (raw || "").replace(/\s+/g, " ").trim();
  if (!t) return t;
  for (const [re, to] of SHORT) if (re.test(t)) { t = t.replace(re, to); break; }
  t = t.replace(/\(\s*([A-Za-z]+)\s*-\s*([0-9IVX]+[A-Z]?)\s*\)/g, "($1-$2)"); // "(MN - 1A)" → "(MN-1A)"
  t = t.replace(/\(([^()]+)\)\s*\(\1\)/g, "($1)"); // a code written twice
  t = t.replace(/\((\d+)\)\s*\(([A-Z]+-\1)\)/g, "($2)"); // "(303) (CHEM-303)" → "(CHEM-303)"
  t = t.replace(/\(GE-IV\)\s*\(GE-4\)/g, "(GE-4)");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
