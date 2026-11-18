// How Rewind picks its look, with no settings to fiddle with:
// - the phone is in dark mode → night look
// - the phone is in light mode → day, then dusk from 5 pm, then night from 7 pm until 5 am
// - "Dark theme" switch in the menu → always night look (the only choice we keep)
// The same rules run before the first paint (inline script in app/layout.tsx) so nothing flashes.
export const NIGHT_FROM = 19, DUSK_FROM = 17, DAY_FROM = 5;
export const forcedDark = () => /(?:^|; )theme=dark/.test(document.cookie);

export function applyLook() {
  const d = document.documentElement; const h = new Date().getHours();
  const night = h >= NIGHT_FROM || h < DAY_FROM;
  if (forcedDark()) { d.dataset.theme = "dark"; delete d.dataset.auto; }
  else if (night) { d.dataset.theme = "dark"; d.dataset.auto = "1"; }
  else { delete d.dataset.theme; delete d.dataset.auto; }
  const dark = d.dataset.theme === "dark" || matchMedia("(prefers-color-scheme: dark)").matches;
  const sky = dark ? "night" : h >= DUSK_FROM ? "sunset" : "day";
  const changed = d.dataset.sky !== sky; d.dataset.sky = sky;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0D1224" : "#EAF4FE"));
  if (changed) window.dispatchEvent(new Event("rw-sky"));
}

export function setForcedDark(on: boolean) {
  document.cookie = on ? "theme=dark; path=/; max-age=31536000; samesite=lax" : "theme=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** Inline, before first paint. Also clears the old Appearance / Sky choices from the menu we removed. */
export const LOOK_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,h=new Date().getHours();
if(/(?:^|; )sky=/.test(c))document.cookie="sky=; path=/; max-age=0";
if(/(?:^|; )theme=light/.test(c)){document.cookie="theme=; path=/; max-age=0";delete d.dataset.theme}
var forced=/(?:^|; )theme=dark/.test(c);
if(!forced&&(h>=${NIGHT_FROM}||h<${DAY_FROM})){d.dataset.theme="dark";d.dataset.auto="1"}
var dark=d.dataset.theme==="dark"||matchMedia("(prefers-color-scheme: dark)").matches;
d.dataset.sky=dark?"night":h>=${DUSK_FROM}?"sunset":"day"}catch(e){}})();`;
