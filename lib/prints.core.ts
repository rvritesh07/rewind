// The pure parts of paper fingerprints (lib/prints.ts), kept apart so tests can load them without the server.
export const bandsOf = (ph: string) => Array.from({ length: 8 }, (_, i) => `b${i}:${ph.slice(i * 2, i * 2 + 2)}`);
export function hamming(a: string, b: string) { let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; }
