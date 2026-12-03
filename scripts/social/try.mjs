// Which Gemini models can make pictures with our key, and one test picture from each (report only).
import { writeFileSync } from "node:fs";
const out = process.argv[2], key = (process.env.GEMINI_API_KEY || "").trim();
const base = "https://generativelanguage.googleapis.com/v1beta";
const list = await fetch(`${base}/models?pageSize=200`, { headers: { "x-goog-api-key": key } }).then((r) => r.json());
const names = (list.models || []).map((m) => m.name.replace("models/", "")).filter((n) => /image|imagen/i.test(n));
console.log("image models:", names.join(", ") || JSON.stringify(list).slice(0, 300));
const prompt = "Candid documentary photograph, an Indian college student revising late at night on a hostel bed, printed question papers spread around, warm desk-lamp glow, soft film grain, muted colours, shallow depth of field, lots of empty dark space in the upper half, no text, no logos. Vertical 4:5.";
for (const m of names.filter((n) => !/imagen/i.test(n)).slice(0, 4)) {
  const r = await fetch(`${base}/models/${m}:generateContent`, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:5" } } }) });
  const j = await r.json().catch(() => ({}));
  const img = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (img) { writeFileSync(`${out}/${m}.png`, Buffer.from(img.data, "base64")); console.log(m, "OK", img.mimeType); }
  else console.log(m, r.status, JSON.stringify(j.error || j).slice(0, 250));
}
for (const m of names.filter((n) => /imagen/i.test(n)).slice(0, 2)) {
  const r = await fetch(`${base}/models/${m}:predict`, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: "3:4" } }) });
  const j = await r.json().catch(() => ({}));
  const b = j.predictions?.[0]?.bytesBase64Encoded;
  if (b) { writeFileSync(`${out}/${m}.png`, Buffer.from(b, "base64")); console.log(m, "OK"); } else console.log(m, r.status, JSON.stringify(j.error || j).slice(0, 250));
}
