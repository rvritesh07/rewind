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
  const sky = pickedSky() || (dark ? "night" : h >= DUSK_FROM || night ? "sunset" : "day"); // light look late at night: the dusk sky
  const changed = d.dataset.sky !== sky; d.dataset.sky = sky;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0D1224" : "#EAF4FE"));
  if (changed) window.dispatchEvent(new Event("rw-sky"));
}

// the home page sky can also be fixed by hand (Menu → Sky): Day, Dusk or Night; Auto follows the look above
export type SkyPick = "day" | "sunset" | "night" | null;
export const pickedSky = (): SkyPick => (document.cookie.match(/(?:^|; )sky=(day|sunset|night)/)?.[1] as SkyPick) || null;
export function setSkyPick(p: SkyPick) {
  document.cookie = p ? `sky=${p}; path=/; max-age=31536000; samesite=lax` : "sky=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** What the automatic rules would show right now (phone dark mode, or night hours). */
export const autoDark = () => { const h = new Date().getHours(); return matchMedia("(prefers-color-scheme: dark)").matches || h >= NIGHT_FROM || h < DAY_FROM; };

export function setPick(p: Pick) {
  document.cookie = p ? `theme=${p}; path=/; max-age=31536000; samesite=lax` : "theme=; path=/; max-age=0; samesite=lax";
  applyLook();
}

/** Inline, before first paint. */
export const LOOK_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,h=new Date().getHours();
var m=c.match(/(?:^|; )theme=(dark|light)/),n=h>=${NIGHT_FROM}||h<${DAY_FROM};
if(m)d.dataset.theme=m[1];else if(n){d.dataset.theme="dark";d.dataset.auto="1"}
var t=d.dataset.theme,dark=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.tod=h<5?"late":h<12?"morning":h<${DUSK_FROM}?"afternoon":h<${NIGHT_FROM}?"evening":"night";
var home=location.pathname==="/";if(home&&scrollY<60){d.classList.add("sky-home-on","sky-top");d.style.setProperty("--hdr","0")}
var k=c.match(/(?:^|; )sky=(day|sunset|night)/);d.dataset.sky=k?k[1]:dark?"night":(h>=${DUSK_FROM}||n)?"sunset":"day";
if(home){var s=d.dataset.sky;["/sky/sky-"+s+".avif","/sky/meadow-"+s+".webp"].forEach(function(u){var l=document.createElement("link");l.rel="preload";l.as="image";l.href=u;l.setAttribute("fetchpriority","high");document.head.appendChild(l)})}}catch(e){}})();`;
