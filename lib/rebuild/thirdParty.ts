// Does a paper's original carry another website's mark? Coaching and paper sites stamp their name, address or a
// "downloaded from" line on the PDFs they share; the exam's own board or university doesn't count (its address is part
// of the paper). Used to decide whether a retyped paper may show its original instead (scripts/originals.ts).
const OFFICIAL = /\.(ac|edu|gov|nic|res|ernet)\.in$|\.(edu|gov)$|\.gov\.[a-z]{2}$/i;
// official exam bodies whose sites end in .org / .com / .in
const OFFICIAL_SITES = /^(www\.)?(cisce\.org|nta\.ac\.in|ibps\.in|nios\.ac\.in|cbseacademic\.nic\.in|jacjharkhand\.in|wbchse\.wb\.gov\.in|upmsp\.edu\.in|biharboardonline\.(com|bihar\.gov\.in)|mpbse\.nic\.in|kseab\.karnataka\.gov\.in|bseodisha\.ac\.in)$/i;
const SITES = /\b(collegedekho|shiksha|jagran\s*josh|careers\s*360|selfstudys|vedantu|byju'?s|toppr|embibe|studocu|examrace|adda\s*247|testbook|gradeup|oliveboard|aglasem|learn\s*cbse|tiwari\s*academy|mycbseguide|edugorilla|scribd|stuvia|padhle|physics\s*wallah|unacademy|exam\s*pyq|previous\s*papers?\.com|indiabix|sarkari\s*result|freshersworld|minglebox|kopykitab|oswaal|arihant|gseb\s*info|smartkeeda)\b/i;
const PHRASES = /\b(downloaded\s+from|download(ed)?\s+(more|all)|visit\s+(us|our|www)|for\s+more\s+(papers|question|study)|join\s+(our|us\s+on|the)?\s*(telegram|whatsapp)|telegram\s+(channel|group)|whatsapp\s+group|subscribe\s+(to\s+)?(our|my)|follow\s+us|t\.me\/|youtube\.com|instagram\.com|facebook\.com\/)/i;
const DOMAIN = /\b(?:https?:\/\/)?((?:www\.)?(?:[a-z0-9-]+\.)+(?:com|in|org|net|co|io|info|xyz|online|site|app|me|edu|gov|ac))\b/gi;

/** The other websites' marks found in a paper's text (empty = clean). */
export function thirdPartyMarks(text: string): string[] {
  const t = text.replace(/\s+/g, " "); const found = new Set<string>();
  const s = t.match(SITES); if (s) found.add(s[0].toLowerCase());
  const p = t.match(PHRASES); if (p) found.add(p[0].toLowerCase());
  for (const m of t.matchAll(DOMAIN)) {
    const d = m[1].toLowerCase(); const before = t[m.index! - 1];
    if (before === "@") continue; // an email address (the university's own office often prints one)
    if (OFFICIAL.test(d) || OFFICIAL_SITES.test(d) || /^\d/.test(d)) continue;
    if (!/[a-z]{2,}\.[a-z]{2,}/.test(d) || /^(e|i)\.g\.$|^\w\.\w$/.test(d)) continue; // "e.g.", "i.e.", "x.y" in a question
    found.add(d);
  }
  return [...found].slice(0, 5);
}
