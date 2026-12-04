// Pushes to Ritesh's phone (the ntfy app). The topic is a secret (NTFY_TOPIC): anyone who knows it can read the pushes,
// and they carry Skip / Publish links. No topic set → nothing is sent.
let topic = "";
export const setNtfy = (t?: string) => { topic = (t || "").trim(); };
export const ntfy = (init: { headers?: Record<string, string>; body?: string }) =>
  /^[\w-]{8,64}$/.test(topic) ? fetch(`https://ntfy.sh/${topic}`, { method: "POST", ...init }).then(() => undefined, () => undefined) : Promise.resolve(undefined);
