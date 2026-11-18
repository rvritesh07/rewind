// How Rewind picks its look, with no settings to fiddle with:
// - the phone is in dark mode → night look
// - the phone is in light mode → day, then dusk from 5 pm, then night from 7 pm until 5 am
// - the moon switch in the menu flips whatever is showing (dark → light, light → dark) and remembers it;
//   "Auto" next to it goes back to following the phone and the clock
// The same rules run before the first paint (inline script in app/layout.tsx) so nothing flashes.
export const NIGHT_FROM = 19, DUSK_FROM = 17, DAY_FROM = 5;
export type Pick = "dark" | "light" | null;
export const picked = (): Pick => (document.cookie.match(/(?:^|; )theme=(dark|light)/)?.[1] as Pick) || null;
export const isDark = () => { const t = document.documentElement.dataset.theme; return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches); };

export function applyLook() {
  const d = document.documentElement; const h = new Date().getHours();
  const night = h >= NIGHT_FROM || h < DAY_FROM;
  const pick = picked();
  if (pick) { d.dataset.theme = pick; delete d.dataset.auto; }
  else if (night) { d.dataset.theme = "dark"; d.dataset.auto = "1"; }
  else { delete d.dataset.theme; delete d.dataset.auto; }
  const dark = isDark();
  const sky = dark ? "night" : h >= DUSK_FROM || night ? "sunset" : "day"; // light look late at night: the dusk sky
  const changed = d.dataset.sky !== sky; d.dataset.sky = sky;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0D1224" : "#EAF4FE"));
  if (changed) window.dispatchEvent(new Event("rw-sky"));
}

export function setPick(p: Pick) {
  document.cookie = p ? `theme=${p}; path=/; max-age=31536000; samesite=lax` : "theme=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** Inline, before first paint. Also clears the old Appearance / Sky choices from the menu we removed. */
export const LOOK_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,h=new Date().getHours();
if(/(?:^|; )sky=/.test(c))document.cookie="sky=; path=/; max-age=0";
var m=c.match(/(?:^|; )theme=(dark|light)/),n=h>=${NIGHT_FROM}||h<${DAY_FROM};
if(m)d.dataset.theme=m[1];else if(n){d.dataset.theme="dark";d.dataset.auto="1"}
var t=d.dataset.theme,dark=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.sky=dark?"night":(h>=${DUSK_FROM}||n)?"sunset":"day"}catch(e){}})();`;
