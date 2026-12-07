// Which post goes out on a given day, with no saved state: the week's pattern (series.json "week") picks the kind, and
// how many times that kind has come up before picks the item from its pool, so each pool is used in turn and nothing
// repeats until the whole pool has been shown.
export const dayNo = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 864e5);
export function plan(iso, week) {
  const n = dayNo(iso), pos = ((n % 7) + 7) % 7, kind = week[pos];
  const before = (list) => list.filter((k) => k === kind).length;
  return { kind, k: Math.floor(n / 7) * before(week) + before(week.slice(0, pos)), n };
}
// the publish day in India (YYYY-MM-DD) of a moment
export const istDay = (t) => new Date(new Date(t).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
// a fixed, well-spread number for a day, so each day picks a different paper (but the same one if run twice)
export const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
