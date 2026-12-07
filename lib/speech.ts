// Revi's mic, once the student stops: the spoken words tidied into a typed question. Fillers (um, uh, hmm…) and words
// said twice in a row go, the first letter is a capital, and it ends with "?" or "." like a typed one would.
const FILLERS = /(?:^|\s)(?:u+m+|u+h+|h+m+|e+r+m*|a+h+|you know)[,.]?(?=\s|$)/gi;
const ASKS = /^(?:what|why|how|when|where|which|who|whose|is|are|was|were|can|could|do|does|did|will|would|should|kya|kaise|kyun|kab|kaun|kahan)\b|^(?:क्या|कैसे|क्यों|कब|कौन|कहाँ|कितने|कितना)/i;
export function tidySpeech(said: string): string {
  let s = ` ${said} `.replace(FILLERS, " ").replace(/\b(\w+)(?:\s+\1\b)+/gi, "$1")
    .replace(/\s+([,.?!।])/g, "$1").replace(/([,.?!।]){2,}/g, "$1").replace(/\s+/g, " ").trim().replace(/^[,.\s]+|[,\s]+$/g, "");
  if (!s) return "";
  s = s[0].toUpperCase() + s.slice(1);
  return /[.?!।]$/.test(s) ? s : s + (ASKS.test(s) ? "?" : ".");
}
