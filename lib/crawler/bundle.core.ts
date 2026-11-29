// Combined PDFs, the parts that need no server: where a new paper starts (lib/crawler/bundle.ts uses it).

/** How strongly the top of a page looks like the first page of a question paper. */
export function startScore(text: string) {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const top = lines.slice(0, 18).join("\n"), first = lines.slice(0, 7).join("\n");
  let s = 0;
  if (/\b(full|max(imum)?|total)\.?\s*marks?\b|\bmax(imum)?\.?\s*[:\-–]\s*\d{2,3}\s*marks?\b|\bf\.\s?m\.|\bm\.\s?m\.|पूर्णांक|पूर्णाङ्क|अधिकतम\s*अंक/i.test(top)) s += 3;
  if (/\btime\s*(allowed|allotted)?\s*[:\-–]?\s*(\d|(one|two|three|four)\s+hours?)|\bduration\b|\b\d\s*(hours?|hrs?)\b|समय\s*[:\-–]?\s*\d/i.test(top)) s += 2;
  if (/\b(university|vishwavidyalaya|board of|council|commission|examination board)\b|विश्वविद्यालय|परिषद|बोर्ड/i.test(first)) s += 2;
  if (/\b(exam(ination)?|test)\b[^\n]{0,40}\b(19|20)\d{2}\b|\b(19|20)\d{2}\b[^\n]{0,25}\bexam/i.test(top)) s += 1;
  if (/\bsem(ester)?\b|\bsem[\s\-.]*[ivx\d]+\b|सेमेस्टर/i.test(top)) s += 1;
  if (/\b(paper|course|subject)\s*(code|no\.?|[:\-–])|\b(cc|ge|dse|sec|aecc|mj|mn|mdc|core)\s*[-–]?\s*[ivx\d]+\b/i.test(top)) s += 1;
  if (/\b(answer|attempt)\s+(any|all)\b|\binstructions?\b|candidates are required|figures in the (right[- ]hand )?margin/i.test(top)) s += 1;
  if (/^(q\.?\s*)?1\s*[.)]|^(group|section|part)\s*[-–:]?\s*(a|i|1)\b|खण्ड|खंड\s*[-–]?\s*(क|अ)/im.test(top)) s += 1;
  return s;
}
